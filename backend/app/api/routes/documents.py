from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict
from datetime import datetime

from app.api.deps import audit
from app.core.config import get_settings
from app.db.session import get_db
from app.models.domain import GeneratedDocument, DocumentDraft
from app.schemas import DocumentGenerateRequest, GeneratedDocumentRead
from app.services.ai_service import AIService, get_ai_service
from app.services.llm_router import get_llm_router, TaskType
from app.services.doc_export import generate_pdf_buffer, generate_docx_buffer

router = APIRouter(prefix="/documents", tags=["Documents"])

ALLOWED_MULTIMODAL_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
}


@router.post("/generate", response_model=GeneratedDocumentRead)
def generate(
    payload: DocumentGenerateRequest,
    request: Request,
    db: Session = Depends(get_db),
    ai_service: AIService = Depends(get_ai_service),
):
    document = ai_service.document_generation_response(payload.doc_type, payload.facts)
    row = GeneratedDocument(
        case_id=payload.case_id,
        user_id=payload.user_id,
        doc_type=payload.doc_type,
        content_text=document["content_text"],
        format_compliant=document["format_compliant"],
    )
    db.add(row)
    db.flush()
    audit(db, request, "documents.generate", payload.user_id)
    db.commit()
    db.refresh(row)
    return row


@router.get("/user/{user_id}", response_model=list[GeneratedDocumentRead])
def user_documents(user_id: UUID, db: Session = Depends(get_db)):
    return db.scalars(select(GeneratedDocument).where(GeneratedDocument.user_id == user_id)).all()


@router.get("/{doc_id}", response_model=GeneratedDocumentRead)
def get_document(doc_id: UUID, db: Session = Depends(get_db)):
    row = db.get(GeneratedDocument, doc_id)
    if not row:
        raise HTTPException(status_code=404, detail="Document not found")
    return row


class DocumentExportRequest(BaseModel):
    content_text: str


class DocumentDraftCreate(BaseModel):
    user_id: UUID | None = None
    doc_type: str
    form_data: dict | None = None
    content_text: str


class DocumentDraftRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    draft_id: UUID
    user_id: UUID | None = None
    doc_type: str
    form_data: dict | None = None
    content_text: str
    created_at: datetime
    updated_at: datetime


@router.post("/generate-pdf")
def generate_pdf(payload: DocumentExportRequest):
    buffer = generate_pdf_buffer(payload.content_text)
    return Response(content=buffer.read(), media_type="application/pdf")


@router.post("/generate-docx")
def generate_docx(payload: DocumentExportRequest):
    buffer = generate_docx_buffer(payload.content_text)
    return Response(
        content=buffer.read(),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )


@router.post("/save-draft", response_model=DocumentDraftRead)
def save_draft(payload: DocumentDraftCreate, db: Session = Depends(get_db)):
    row = DocumentDraft(
        user_id=payload.user_id,
        doc_type=payload.doc_type,
        form_data=payload.form_data,
        content_text=payload.content_text,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


class ClassifyRequest(BaseModel):
    description: str

@router.post("/classify")
def classify_document(payload: ClassifyRequest):
    """Classifies a user's free-text situation and returns the top matching documents and resources."""
    llm_router = get_llm_router()
    
    system_prompt = (
        "You are an expert legal assistant in Karnataka. A user will describe their situation. "
        "You must determine which 1 to 3 legal documents they need to generate from the following list:\n"
        "Complaint, Petition Draft, Written Statement, Police Complaint, Cyber Crime Complaint, "
        "Consumer Complaint, RTI Application, Legal aid application, Rental Agreement, Power of Attorney, "
        "Affidavit, Legal Notice, Reply Notice.\n\n"
        "ALSO, determine which 1 or 2 legal resources they should read from the following list:\n"
        "dlsa, police, women, consumer\n\n"
        "Respond strictly with a JSON object in this format:\n"
        "{\n"
        '  "documents": [\n'
        '    {"id": "Exact Name of Document from list", "reason": "A 1-line reason why"}\n'
        '  ],\n'
        '  "resources": [\n'
        '    {"id": "Exact Resource ID from list"}\n'
        '  ]\n'
        "}"
    )
    
    result = llm_router.route(
        TaskType.CLASSIFICATION,
        [{"role": "user", "content": payload.description}],
        system_prompt=system_prompt,
    )
    
    text = result.get("text", "{}")
    import json
    
    # Try to parse the JSON output from the LLM
    try:
        # Strip potential markdown formatting (like ```json ... ```)
        text = text.strip()
        if text.startswith("```json"):
            text = text[7:]
        if text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
        
        parsed = json.loads(text)
        return parsed
    except json.JSONDecodeError:
        # Fallback if LLM failed to return pure JSON
        return {
            "documents": [
                {"id": "Complaint", "reason": "General complaint based on your description."}
            ],
            "resources": [{"id": "dlsa"}]
        }


class DraftAndAuditRequest(BaseModel):
    doc_type: str
    facts: dict
    language: str = "English"


@router.post("/draft-and-audit")
def draft_and_audit_document(payload: DraftAndAuditRequest):
    """Two-model pipeline: Gemini drafts the full legal document, Groq audits it in JSON."""
    llm_router = get_llm_router()
    return llm_router.draft_and_audit(
        doc_type=payload.doc_type,
        facts=payload.facts,
        language=payload.language,
    )


@router.post("/analyze-upload")
async def analyze_uploaded_document(
    file: UploadFile = File(...),
    prompt: str = Form(""),
    language: str = Form("English"),
):
    """Analyze an uploaded PDF or image directly using Gemini native multimodal understanding."""
    mime_type = (file.content_type or "").lower()
    if mime_type not in ALLOWED_MULTIMODAL_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{mime_type}'. Allowed: PDF, JPEG, PNG, WEBP.",
        )

    settings = get_settings()
    max_bytes = settings.max_document_size_mb * 1024 * 1024
    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(file_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_document_size_mb} MB.",
        )

    llm_router = get_llm_router()
    if not llm_router.gemini_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini API key is not configured for multimodal document analysis.",
        )

    try:
        return llm_router.analyze_document_bytes(
            file_bytes=file_bytes,
            mime_type=mime_type,
            user_prompt=prompt or None,
            language=language,
        )
    except RuntimeError as exc:
        if "rate limit" in str(exc).lower():
            raise HTTPException(status_code=429, detail=str(exc)) from exc
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Multimodal document analysis failed: {exc}") from exc

