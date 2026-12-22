import os
from datetime import datetime, timezone
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from pydantic import BaseModel

from app.db.session import get_db
from app.models.domain import (
    User,
    AdvocateProfile,
    AdvocateAvailability,
    ConsultationAppointment,
    Notification,
    ConsultationDocument,
    ConsultationMessage,
)
from app.models.enums import ConsultationDocumentType
from app.schemas.advocates import ConsultationAppointmentCreate, ConsultationAppointmentRead, ConsultationAppointmentUpdate
from app.schemas.consultation import (
    ConsultationDocumentRead,
    ConsultationMessageCreate,
    ConsultationMessageRead,
)
from app.api.deps import get_current_user, audit
from app.services.document_storage import get_document_storage

router = APIRouter(prefix="/consultations", tags=["consultations"])

class RescheduleRequest(BaseModel):
    new_date: str
    new_start_time: str
    new_end_time: str
    message: Optional[str] = None

def _create_notification(db: Session, user_id: UUID, title: str, message: str):
    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        channel="in_app"
    )
    db.add(notification)

def _mask_meeting_details(appointment: ConsultationAppointment):
    if appointment.status not in ["CONFIRMED", "COMPLETED"]:
        appointment.meeting_details = None
    return appointment

def _enrich_appointment(appointment: ConsultationAppointment, db: Session) -> dict:
    """Convert appointment to dict and populate advocate_name / citizen_name from DB."""
    # Collect field values
    data = {}
    for col in appointment.__table__.columns:
        data[col.name] = getattr(appointment, col.name)
    # Enrich names
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    citizen = db.query(User).filter(User.user_id == appointment.citizen_id).first()
    data['advocate_name'] = advocate.full_name if advocate else None
    data['citizen_name'] = citizen.name if citizen else None
    return appointment

@router.post("", response_model=ConsultationAppointmentRead)
def book_consultation(
    appointment_in: ConsultationAppointmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Transactional lock to prevent double booking race conditions
    slot = db.query(AdvocateAvailability).with_for_update().filter(
        AdvocateAvailability.id == appointment_in.availability_id,
        AdvocateAvailability.advocate_id == appointment_in.advocate_id,
        AdvocateAvailability.is_available == True
    ).first()
    
    if not slot:
        raise HTTPException(status_code=400, detail="Time slot is not available")
        
    slot.is_available = False
    
    appointment = ConsultationAppointment(
        citizen_id=current_user.user_id,
        **appointment_in.model_dump() if hasattr(appointment_in, 'model_dump') else appointment_in.dict()
    )
    db.add(appointment)
    
    # Notify Advocate
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment_in.advocate_id).first()
    if advocate:
        _create_notification(
            db, advocate.user_id, "New Consultation Request", 
            f"You have a new consultation request on {appointment.appointment_date}."
        )
    
    # Notify Citizen
    _create_notification(
        db, current_user.user_id, "Appointment Requested", 
        f"Your consultation request for {appointment.appointment_date} has been submitted."
    )
    
    db.commit()
    db.refresh(appointment)
    return _mask_meeting_details(appointment)

@router.get("", response_model=List[ConsultationAppointmentRead])
@router.get("/my", response_model=List[ConsultationAppointmentRead])
def my_consultations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    if advocate:
        appointments = db.query(ConsultationAppointment).filter(ConsultationAppointment.advocate_id == advocate.id).all()
    else:
        appointments = db.query(ConsultationAppointment).filter(ConsultationAppointment.citizen_id == current_user.user_id).all()
    
    result = []
    for app in appointments:
        _mask_meeting_details(app)
        # Attach names for display
        adv = db.query(AdvocateProfile).filter(AdvocateProfile.id == app.advocate_id).first()
        citizen = db.query(User).filter(User.user_id == app.citizen_id).first()
        app.advocate_name = adv.full_name if adv else None
        app.citizen_name = citizen.name if citizen else None
        result.append(app)
    return result

@router.get("/unread-counts")
def get_unread_message_counts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return unread chat message counts per consultation for the logged-in user."""
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    if advocate:
        appointments = db.query(ConsultationAppointment.id).filter(
            ConsultationAppointment.advocate_id == advocate.id,
            ConsultationAppointment.status.in_(["CONFIRMED", "COMPLETED"]),
        ).all()
    else:
        appointments = db.query(ConsultationAppointment.id).filter(
            ConsultationAppointment.citizen_id == current_user.user_id,
            ConsultationAppointment.status.in_(["CONFIRMED", "COMPLETED"]),
        ).all()

    appointment_ids = [row[0] for row in appointments]
    if not appointment_ids:
        return {"total_unread": 0, "counts": {}}

    rows = (
        db.query(ConsultationMessage.appointment_id, func.count(ConsultationMessage.id))
        .filter(
            ConsultationMessage.appointment_id.in_(appointment_ids),
            ConsultationMessage.sender_user_id != current_user.user_id,
            ConsultationMessage.read_at.is_(None),
        )
        .group_by(ConsultationMessage.appointment_id)
        .all()
    )
    counts = {str(appt_id): int(cnt) for appt_id, cnt in rows}
    return {"total_unread": sum(counts.values()), "counts": counts}


@router.get("/{appointment_id}", response_model=ConsultationAppointmentRead)
def get_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
        
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    
    if appointment.citizen_id != current_user.user_id and (not advocate or appointment.advocate_id != advocate.id):
        raise HTTPException(status_code=403, detail="Not authorized")
    
    adv = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    citizen = db.query(User).filter(User.user_id == appointment.citizen_id).first()
    appointment.advocate_name = adv.full_name if adv else None
    appointment.citizen_name = citizen.name if citizen else None
        
    return _mask_meeting_details(appointment)

def _update_status(appointment_id: UUID, new_status: str, db: Session, current_user: User, is_advocate: bool = False, extra_data: dict = None):
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
        
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    
    if is_advocate:
        if not advocate or appointment.advocate_id != advocate.id:
            raise HTTPException(status_code=403, detail="Not authorized")
    else:
        if appointment.citizen_id != current_user.user_id:
            raise HTTPException(status_code=403, detail="Not authorized")
            
    # Transition Rules
    valid_transitions = {
        "PENDING": ["CONFIRMED", "REJECTED", "RESCHEDULE_REQUESTED", "CANCELLED"],
        "CONFIRMED": ["RESCHEDULE_REQUESTED", "CANCELLED", "COMPLETED"],
        "RESCHEDULE_REQUESTED": ["CONFIRMED", "CANCELLED"],
        "REJECTED": [],
        "CANCELLED": [],
        "COMPLETED": []
    }
    
    if new_status not in valid_transitions.get(appointment.status, []):
        raise HTTPException(status_code=400, detail=f"Invalid transition from {appointment.status} to {new_status}")
            
    appointment.status = new_status
    
    if extra_data:
        for k, v in extra_data.items():
            setattr(appointment, k, v)
    
    # If cancelled or rejected, free the slot
    if new_status in ["CANCELLED", "REJECTED"]:
        slot = db.query(AdvocateAvailability).filter(AdvocateAvailability.id == appointment.availability_id).first()
        if slot:
            slot.is_available = True

    # Notifications
    target_user_id = appointment.citizen_id if is_advocate else advocate.user_id if advocate else None
    
    # If a citizen is canceling, we notify the advocate (if we can find the advocate's user_id)
    if not is_advocate:
        adv = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
        target_user_id = adv.user_id if adv else None
        
    if target_user_id:
        if new_status == "CONFIRMED":
            _create_notification(db, target_user_id, "Appointment Confirmed", f"Your appointment has been confirmed.")
        elif new_status == "REJECTED":
            _create_notification(db, target_user_id, "Appointment Rejected", "Your appointment request was declined.")
        elif new_status == "RESCHEDULE_REQUESTED":
            _create_notification(db, target_user_id, "Reschedule Requested", "A new time has been proposed for your appointment.")
        elif new_status == "CANCELLED":
            _create_notification(db, target_user_id, "Appointment Cancelled", "The appointment has been cancelled.")
        elif new_status == "COMPLETED":
            _create_notification(db, target_user_id, "Appointment Completed", "Your consultation has been marked as completed.")
            
    db.commit()
    db.refresh(appointment)
    return _mask_meeting_details(appointment)

@router.patch("/{appointment_id}/accept", response_model=ConsultationAppointmentRead)
def accept_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _update_status(appointment_id, "CONFIRMED", db, current_user, is_advocate=True)

@router.patch("/{appointment_id}/reject", response_model=ConsultationAppointmentRead)
def reject_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _update_status(appointment_id, "REJECTED", db, current_user, is_advocate=True)

@router.patch("/{appointment_id}/reschedule", response_model=ConsultationAppointmentRead)
def reschedule_appointment(
    appointment_id: UUID,
    req: RescheduleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    extra = {
        "proposed_date": req.new_date,
        "proposed_start_time": req.new_start_time,
        "proposed_end_time": req.new_end_time,
        "advocate_message": req.message
    }
    return _update_status(appointment_id, "RESCHEDULE_REQUESTED", db, current_user, is_advocate=True, extra_data=extra)

@router.patch("/{appointment_id}/reschedule/accept", response_model=ConsultationAppointmentRead)
def accept_reschedule_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
        
    if appointment.citizen_id != current_user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
        
    if appointment.status != "RESCHEDULE_REQUESTED":
        raise HTTPException(status_code=400, detail="Appointment is not in RESCHEDULE_REQUESTED state")
        
    extra = {
        "appointment_date": appointment.proposed_date,
        "start_time": appointment.proposed_start_time,
        "end_time": appointment.proposed_end_time,
        "proposed_date": None,
        "proposed_start_time": None,
        "proposed_end_time": None
    }
    return _update_status(appointment_id, "CONFIRMED", db, current_user, is_advocate=False, extra_data=extra)

@router.patch("/{appointment_id}/reschedule/decline", response_model=ConsultationAppointmentRead)
def decline_reschedule_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Appointment not found")
        
    if appointment.citizen_id != current_user.user_id:
        raise HTTPException(status_code=403, detail="Not authorized")
        
    if appointment.status != "RESCHEDULE_REQUESTED":
        raise HTTPException(status_code=400, detail="Appointment is not in RESCHEDULE_REQUESTED state")
        
    return _update_status(appointment_id, "CANCELLED", db, current_user, is_advocate=False)

@router.patch("/{appointment_id}/complete", response_model=ConsultationAppointmentRead)
def complete_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _update_status(appointment_id, "COMPLETED", db, current_user, is_advocate=True)

@router.patch("/{appointment_id}/cancel", response_model=ConsultationAppointmentRead)
def cancel_appointment(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return _update_status(appointment_id, "CANCELLED", db, current_user, is_advocate=False)


class StatusUpdateRequest(BaseModel):
    status: str
    scheduled_date_time: Optional[str] = None
    reschedule_reason: Optional[str] = None
    meeting_link: Optional[str] = None
    contact_details: Optional[str] = None


@router.patch("/{appointment_id}/status", response_model=ConsultationAppointmentRead)
def update_status_generic(
    appointment_id: UUID,
    payload: StatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    is_advocate = advocate is not None
    extra = {}
    if payload.meeting_link or payload.contact_details:
        extra["meeting_details"] = payload.meeting_link or payload.contact_details
    if payload.reschedule_reason:
        extra["advocate_message"] = payload.reschedule_reason
    return _update_status(appointment_id, payload.status.upper(), db, current_user, is_advocate=is_advocate, extra_data=extra)


# ── Secure Document Sharing Endpoints (Tasks 7, 8, 9, 10, 18) ─────────────

@router.post("/{appointment_id}/documents", response_model=ConsultationDocumentRead, status_code=status.HTTP_201_CREATED)
async def upload_document(
    appointment_id: UUID,
    file: UploadFile = File(...),
    document_type: str = Form(ConsultationDocumentType.OTHER.value),
    description: Optional[str] = Form(None),
    request: Request = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Secure document upload for CONFIRMED/COMPLETED consultations only.
    Allowed uploader: citizen who owns appointment.
    Sanitizes filename against path traversal.
    """
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Consultation appointment not found")

    is_owner = appointment.citizen_id == current_user.user_id
    if not is_owner:
        raise HTTPException(status_code=403, detail="Only the citizen who owns this appointment can upload documents")

    allowed_statuses = {"CONFIRMED", "COMPLETED"}
    if appointment.status not in allowed_statuses:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Document upload not permitted for appointment status '{appointment.status}'. "
                "Documents can only be shared once the consultation is CONFIRMED."
            ),
        )

    file_bytes = await file.read()
    raw_filename = file.filename or "document.pdf"
    filename = os.path.basename(raw_filename.replace("\\", "/"))
    if not filename or filename == ".":
        filename = "document.pdf"

    storage_service = get_document_storage()
    is_valid, detected_mime, error_msg = storage_service.validate_file(
        file_bytes=file_bytes,
        original_filename=filename,
        content_type=file.content_type,
    )
    if not is_valid:
        raise HTTPException(status_code=400, detail=error_msg)

    storage_key = storage_service.save_file(
        file_bytes=file_bytes,
        original_filename=filename,
        appointment_id=str(appointment_id),
    )

    doc_type_clean = document_type.upper() if document_type else ConsultationDocumentType.OTHER.value
    valid_types = [t.value for t in ConsultationDocumentType]
    if doc_type_clean not in valid_types:
        doc_type_clean = ConsultationDocumentType.OTHER.value

    doc = ConsultationDocument(
        appointment_id=appointment_id,
        uploaded_by_user_id=current_user.user_id,
        original_filename=filename,
        storage_key=storage_key,
        mime_type=detected_mime,
        file_size=len(file_bytes),
        document_type=doc_type_clean,
        description=description,
    )
    db.add(doc)

    # Notify assigned advocate that a document has been uploaded (privacy-safe, no sensitive text)
    adv = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    if adv and adv.user_id:
        _create_notification(
            db,
            adv.user_id,
            "New Document Uploaded",
            "A supporting document was uploaded to your confirmed consultation."
        )

    audit(db, request, "consultations.upload_document", current_user.user_id)
    db.commit()
    db.refresh(doc)

    return ConsultationDocumentRead(
        id=doc.id,
        appointment_id=doc.appointment_id,
        filename=doc.original_filename,
        mime_type=doc.mime_type,
        size=doc.file_size,
        document_type=doc.document_type,
        description=doc.description,
        uploaded_at=doc.created_at,
    )


@router.get("/{appointment_id}/documents", response_model=List[ConsultationDocumentRead])
def list_documents(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List document metadata for authorized citizen or assigned advocate."""
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Consultation appointment not found")

    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    is_citizen = appointment.citizen_id == current_user.user_id
    is_assigned_advocate = (advocate is not None and appointment.advocate_id == advocate.id)

    if not (is_citizen or is_assigned_advocate):
        raise HTTPException(status_code=403, detail="Unauthorized to view documents for this appointment")

    if appointment.status not in {"CONFIRMED", "COMPLETED"}:
        raise HTTPException(
            status_code=400,
            detail="Document sharing is inactive until the consultation is CONFIRMED",
        )

    documents = db.query(ConsultationDocument).filter(
        ConsultationDocument.appointment_id == appointment_id,
        ConsultationDocument.deleted_at.is_(None),
    ).order_by(ConsultationDocument.created_at.desc()).all()

    return [
        ConsultationDocumentRead(
            id=d.id,
            appointment_id=d.appointment_id,
            filename=d.original_filename,
            mime_type=d.mime_type,
            size=d.file_size,
            document_type=d.document_type,
            description=d.description,
            uploaded_at=d.created_at,
        )
        for d in documents
    ]


@router.get("/{appointment_id}/documents/{document_id}/download")
def download_document(
    appointment_id: UUID,
    document_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Secure document download."""
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Consultation appointment not found")

    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.user_id == current_user.user_id).first()
    is_citizen = appointment.citizen_id == current_user.user_id
    is_assigned_advocate = (advocate is not None and appointment.advocate_id == advocate.id)

    if not (is_citizen or is_assigned_advocate):
        raise HTTPException(status_code=403, detail="Unauthorized to download this document")

    if appointment.status not in {"CONFIRMED", "COMPLETED"}:
        raise HTTPException(status_code=403, detail="Documents cannot be downloaded until consultation is confirmed")

    doc = db.query(ConsultationDocument).filter(ConsultationDocument.id == document_id).first()
    if not doc or doc.appointment_id != appointment_id:
        raise HTTPException(status_code=404, detail="Document not found for this consultation")

    if doc.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Document has been deleted")

    storage_service = get_document_storage()
    file_bytes = storage_service.get_file(doc.storage_key)
    if not file_bytes:
        raise HTTPException(status_code=404, detail="Document file not found in storage")

    audit(db, request, f"consultations.download_document.{doc.id}", current_user.user_id)

    safe_filename = doc.original_filename.replace('"', '\\"')

    return Response(
        content=file_bytes,
        media_type=doc.mime_type,
        headers={
            "Content-Disposition": f'attachment; filename="{safe_filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-cache, no-store, must-revalidate",
        },
    )


@router.delete("/{appointment_id}/documents/{document_id}")
def delete_document(
    appointment_id: UUID,
    document_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Citizen deletes their uploaded document. Soft deletes metadata."""
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Consultation appointment not found")

    doc = db.query(ConsultationDocument).filter(ConsultationDocument.id == document_id).first()
    if not doc or doc.appointment_id != appointment_id:
        raise HTTPException(status_code=404, detail="Document not found for this consultation")

    if doc.deleted_at is not None:
        raise HTTPException(status_code=404, detail="Document has already been deleted")

    if doc.uploaded_by_user_id != current_user.user_id:
        raise HTTPException(status_code=403, detail="Only the uploader can delete this document")

    doc.deleted_at = func.now()
    audit(db, request, f"consultations.delete_document.{doc.id}", current_user.user_id)
    db.commit()

    return {"detail": "Document deleted successfully", "id": str(document_id)}


# ── Private Citizen ↔ Advocate Chat (CONFIRMED / COMPLETED consultations) ────

def _authorize_chat_participant(
    appointment_id: UUID,
    db: Session,
    current_user: User,
) -> tuple[ConsultationAppointment, str, Optional[UUID]]:
    """
    Validate that the caller is strictly the citizen or assigned advocate on
    a CONFIRMED/COMPLETED consultation.
    Returns (appointment, sender_role, recipient_user_id).
    """
    appointment = db.query(ConsultationAppointment).filter(ConsultationAppointment.id == appointment_id).first()
    if not appointment:
        raise HTTPException(status_code=404, detail="Consultation appointment not found")

    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    is_citizen = appointment.citizen_id == current_user.user_id
    is_assigned_advocate = advocate is not None and advocate.user_id == current_user.user_id

    if not (is_citizen or is_assigned_advocate):
        raise HTTPException(status_code=403, detail="Not authorized to access chat for this consultation")

    if appointment.status not in {"CONFIRMED", "COMPLETED"}:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Chat is not available for appointment status '{appointment.status}'. "
                "Chat unlocks once the consultation is CONFIRMED."
            ),
        )

    if is_citizen:
        return appointment, "CITIZEN", (advocate.user_id if advocate else None)
    return appointment, "ADVOCATE", appointment.citizen_id


def _serialize_message(msg: ConsultationMessage, sender_names: dict[UUID, str]) -> ConsultationMessageRead:
    return ConsultationMessageRead(
        id=msg.id,
        appointment_id=msg.appointment_id,
        sender_user_id=msg.sender_user_id,
        sender_name=sender_names.get(msg.sender_user_id),
        sender_role=msg.sender_role,
        message_text=msg.message_text,
        created_at=msg.created_at,
        read_at=msg.read_at,
    )


def _load_sender_names(db: Session, messages: List[ConsultationMessage]) -> dict[UUID, str]:
    sender_ids = {m.sender_user_id for m in messages}
    if not sender_ids:
        return {}
    users = db.query(User).filter(User.user_id.in_(sender_ids)).all()
    return {u.user_id: u.name for u in users}


@router.get("/{appointment_id}/messages", response_model=List[ConsultationMessageRead])
def list_consultation_messages(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return full chronological chat history and mark incoming messages as read."""
    _authorize_chat_participant(appointment_id, db, current_user)

    messages = (
        db.query(ConsultationMessage)
        .filter(ConsultationMessage.appointment_id == appointment_id)
        .order_by(ConsultationMessage.created_at.asc(), ConsultationMessage.id.asc())
        .all()
    )

    now = datetime.now(timezone.utc)
    updated_read = False
    for msg in messages:
        if msg.sender_user_id != current_user.user_id and msg.read_at is None:
            msg.read_at = now
            updated_read = True
    if updated_read:
        db.commit()

    sender_names = _load_sender_names(db, messages)
    return [_serialize_message(m, sender_names) for m in messages]


@router.post("/{appointment_id}/messages", response_model=ConsultationMessageRead, status_code=status.HTTP_201_CREATED)
def send_consultation_message(
    appointment_id: UUID,
    payload: ConsultationMessageCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Persist a new message between the citizen and their assigned advocate."""
    _, sender_role, recipient_user_id = _authorize_chat_participant(appointment_id, db, current_user)

    clean_text = payload.message_text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    msg = ConsultationMessage(
        appointment_id=appointment_id,
        sender_user_id=current_user.user_id,
        sender_role=sender_role,
        message_text=clean_text,
        created_at=datetime.now(timezone.utc),
    )
    db.add(msg)

    if recipient_user_id and recipient_user_id != current_user.user_id:
        sender_label = "your advocate" if sender_role == "ADVOCATE" else "your client"
        _create_notification(
            db,
            recipient_user_id,
            "New Consultation Message",
            f"You received a new message from {sender_label} in your consultation chat.",
        )

    audit(db, request, f"consultations.send_message.{appointment_id}", current_user.user_id)
    db.commit()
    db.refresh(msg)

    return _serialize_message(msg, {current_user.user_id: current_user.name})


@router.get("/{appointment_id}/messages/export")
def export_consultation_messages(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export the full persisted chat record as a plain-text transcript."""
    appointment, _, _ = _authorize_chat_participant(appointment_id, db, current_user)

    messages = (
        db.query(ConsultationMessage)
        .filter(ConsultationMessage.appointment_id == appointment_id)
        .order_by(ConsultationMessage.created_at.asc(), ConsultationMessage.id.asc())
        .all()
    )
    sender_names = _load_sender_names(db, messages)
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    citizen = db.query(User).filter(User.user_id == appointment.citizen_id).first()

    lines = [
        "SMART KARNATAKA NYAYA — CONSULTATION CHAT RECORD",
        "=" * 56,
        f"Consultation ID : {appointment.id}",
        f"Category        : {appointment.legal_category}",
        f"Status          : {appointment.status}",
        f"Citizen         : {citizen.name if citizen else 'Citizen'}",
        f"Advocate        : {advocate.full_name if advocate else 'Advocate'}",
        f"Appointment Date: {appointment.appointment_date} {appointment.start_time}-{appointment.end_time}",
        "=" * 56,
        "",
    ]

    if not messages:
        lines.append("No messages recorded in this consultation.")
    else:
        for msg in messages:
            ts = msg.created_at.isoformat() if msg.created_at else ""
            name = sender_names.get(msg.sender_user_id) or msg.sender_role
            lines.append(f"[{ts}] {name} ({msg.sender_role}):")
            lines.append(msg.message_text)
            lines.append("")

    transcript = "\n".join(lines)
    short_id = str(appointment_id).split("-")[0]
    return Response(
        content=transcript.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="consultation-chat-{short_id}.txt"'},
    )


def _chat_context_and_serialized(appointment_id: UUID, appointment: ConsultationAppointment, db: Session):
    messages = (
        db.query(ConsultationMessage)
        .filter(ConsultationMessage.appointment_id == appointment_id)
        .order_by(ConsultationMessage.created_at.asc(), ConsultationMessage.id.asc())
        .all()
    )
    sender_names = _load_sender_names(db, messages)
    serialized = [
        {
            "id": str(m.id),
            "sender_role": m.sender_role,
            "sender_name": sender_names.get(m.sender_user_id) or m.sender_role,
            "message_text": m.message_text,
            "created_at": m.created_at.isoformat() if m.created_at else "",
            "read_at": m.read_at.isoformat() if m.read_at else None,
        }
        for m in messages
    ]
    context = {
        "legal_category": appointment.legal_category,
        "status": appointment.status,
        "case_summary": appointment.case_summary,
    }
    return context, serialized


class ChatAIPayload(BaseModel):
    language: str = "English"


@router.get("/{appointment_id}/messages/export-pdf")
def export_consultation_messages_pdf(
    appointment_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Export the full persisted chat record and shared document list as a styled PDF."""
    from app.services.doc_export import generate_chat_transcript_pdf

    appointment, _, _ = _authorize_chat_participant(appointment_id, db, current_user)
    _, serialized = _chat_context_and_serialized(appointment_id, appointment, db)
    advocate = db.query(AdvocateProfile).filter(AdvocateProfile.id == appointment.advocate_id).first()
    citizen = db.query(User).filter(User.user_id == appointment.citizen_id).first()
    docs = (
        db.query(ConsultationDocument)
        .filter(
            ConsultationDocument.appointment_id == appointment_id,
            ConsultationDocument.deleted_at.is_(None),
        )
        .order_by(ConsultationDocument.created_at.asc())
        .all()
    )
    doc_items = [
        {"filename": d.original_filename, "document_type": d.document_type, "size": d.file_size}
        for d in docs
    ]
    meta = {
        "id": str(appointment.id),
        "status": appointment.status,
        "citizen_name": citizen.name if citizen else "Citizen",
        "advocate_name": advocate.full_name if advocate else "Advocate",
        "legal_category": appointment.legal_category,
        "appointment_date": appointment.appointment_date,
        "start_time": appointment.start_time,
        "end_time": appointment.end_time,
    }
    pdf_buf = generate_chat_transcript_pdf(meta, serialized, doc_items)
    short_id = str(appointment_id).split("-")[0]
    return Response(
        content=pdf_buf.read(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="consultation-chat-{short_id}.pdf"'},
    )


@router.post("/{appointment_id}/messages/ai-summarize")
def ai_summarize_consultation_chat(
    appointment_id: UUID,
    payload: ChatAIPayload | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI Co-Pilot: summarize the consultation chat into structured case notes (Gemini primary)."""
    from app.services.llm_router import get_llm_router

    appointment, _, _ = _authorize_chat_participant(appointment_id, db, current_user)
    context, serialized = _chat_context_and_serialized(appointment_id, appointment, db)
    language = payload.language if payload else "English"
    return get_llm_router().summarize_consultation_chat(context, serialized, language=language)


@router.post("/{appointment_id}/messages/ai-tasks")
def ai_extract_chat_tasks(
    appointment_id: UUID,
    payload: ChatAIPayload | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI Co-Pilot: extract concrete follow-up tasks from the consultation chat (Groq JSON primary)."""
    from app.services.llm_router import get_llm_router

    appointment, _, _ = _authorize_chat_participant(appointment_id, db, current_user)
    context, serialized = _chat_context_and_serialized(appointment_id, appointment, db)
    language = payload.language if payload else "English"
    return get_llm_router().extract_chat_action_items(context, serialized, language=language)


@router.post("/{appointment_id}/messages/ai-suggest-replies")
def ai_suggest_chat_replies(
    appointment_id: UUID,
    payload: ChatAIPayload | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI Co-Pilot: suggest 3 polite, context-aware reply options (Groq JSON primary)."""
    from app.services.llm_router import get_llm_router

    appointment, sender_role, _ = _authorize_chat_participant(appointment_id, db, current_user)
    context, serialized = _chat_context_and_serialized(appointment_id, appointment, db)
    language = payload.language if payload else "English"
    return get_llm_router().suggest_chat_replies(
        context,
        serialized,
        sender_role=sender_role,
        language=language,
    )

