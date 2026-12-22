import asyncio
import base64
import io
import importlib.util
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import HTTPException, UploadFile
from pydantic import ValidationError
from starlette.datastructures import Headers

from app.core.config import Settings
from app.services.llm_router import LLMRouter, TASK_CONFIGS, TaskType


def _mock_response(json_data: dict, status_code: int = 200) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    resp.raise_for_status.return_value = None
    return resp


def _load_route_module(module_name: str, relative_path: str):
    path = Path(__file__).resolve().parents[1] / relative_path
    spec = importlib.util.spec_from_file_location(module_name, path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


def test_gemini_uses_native_system_instruction_and_header_key():
    router = LLMRouter(gemini_api_key="fake-gemini")
    fake_resp = _mock_response(
        {"candidates": [{"content": {"parts": [{"text": "Formal Notice Draft"}]}}]}
    )
    router._client.post = MagicMock(return_value=fake_resp)

    result = router.route(
        TaskType.DOCUMENT_DRAFT,
        [{"role": "user", "content": "Draft a rental deposit demand notice."}],
        system_prompt="You are a legal document drafting assistant.",
    )

    assert result["provider"] == "gemini"
    args, kwargs = router._client.post.call_args
    assert "?key=" not in args[0]
    assert kwargs["headers"]["x-goog-api-key"] == "fake-gemini"
    assert kwargs["timeout"] == 60.0
    payload = kwargs["json"]
    assert payload["systemInstruction"] == {
        "parts": [{"text": "You are a legal document drafting assistant."}]
    }
    assert len(payload["contents"]) == 1
    assert payload["contents"][0]["role"] == "user"
    assert "4-5 points" not in str(payload["contents"])
    assert payload["generationConfig"] == {
        "temperature": TASK_CONFIGS[TaskType.DOCUMENT_DRAFT]["temperature"],
        "maxOutputTokens": TASK_CONFIGS[TaskType.DOCUMENT_DRAFT]["max_tokens"],
    }
    assert payload["generationConfig"]["maxOutputTokens"] == 4096


def test_translation_and_summarization_route_to_gemini_with_task_configs():
    router = LLMRouter(gemini_api_key="fake-gemini", groq_api_key="fake-groq")
    fake_resp = _mock_response(
        {"candidates": [{"content": {"parts": [{"text": "Translated text"}]}}]}
    )
    router._client.post = MagicMock(return_value=fake_resp)

    router.route(
        TaskType.TRANSLATION,
        [{"role": "user", "content": "Translate this."}],
        system_prompt="Translator prompt",
    )
    translation_payload = router._client.post.call_args.kwargs["json"]
    assert "generativelanguage.googleapis.com" in router._client.post.call_args.args[0]
    assert translation_payload["generationConfig"] == {
        "temperature": 0.1,
        "maxOutputTokens": 2048,
    }

    router.route(
        TaskType.SUMMARIZATION,
        [{"role": "user", "content": "Summarize case intake."}],
        system_prompt="Summary prompt",
    )
    summary_payload = router._client.post.call_args.kwargs["json"]
    assert "generativelanguage.googleapis.com" in router._client.post.call_args.args[0]
    assert summary_payload["generationConfig"] == {
        "temperature": 0.2,
        "maxOutputTokens": 2048,
    }


def test_chat_and_classification_route_to_groq_with_json_mode():
    router = LLMRouter(gemini_api_key="fake-gemini", groq_api_key="fake-groq")
    fake_resp = _mock_response(
        {"choices": [{"message": {"content": '{"category": "property", "urgency": "high"}'}}]}
    )
    router._client.post = MagicMock(return_value=fake_resp)

    router.route(TaskType.CHAT, [{"role": "user", "content": "Hi"}])
    chat_url = router._client.post.call_args.args[0]
    chat_payload = router._client.post.call_args.kwargs["json"]
    assert "api.groq.com" in chat_url
    assert chat_payload["temperature"] == 0.3
    assert chat_payload["max_tokens"] == 1500
    assert "response_format" not in chat_payload

    router.route(TaskType.CLASSIFICATION, [{"role": "user", "content": "Return JSON."}])
    cls_url = router._client.post.call_args.args[0]
    cls_payload = router._client.post.call_args.kwargs["json"]
    assert "api.groq.com" in cls_url
    assert cls_payload["temperature"] == 0.0
    assert cls_payload["max_tokens"] == 256
    assert cls_payload["response_format"] == {"type": "json_object"}


def test_gemini_json_mode_sets_response_mime_type_on_classification_fallback():
    router = LLMRouter(gemini_api_key="fake-gemini", groq_api_key=None)
    fake_resp = _mock_response(
        {"candidates": [{"content": {"parts": [{"text": '{"documents": [], "resources": []}'}]}}]}
    )
    router._client.post = MagicMock(return_value=fake_resp)

    result = router.route(TaskType.CLASSIFICATION, [{"role": "user", "content": "Return JSON."}])
    assert result["provider"] == "gemini"
    payload = router._client.post.call_args.kwargs["json"]
    assert payload["generationConfig"]["responseMimeType"] == "application/json"
    assert payload["generationConfig"]["temperature"] == 0.0
    assert payload["generationConfig"]["maxOutputTokens"] == 256


def test_draft_and_audit_uses_gemini_then_groq_audit_json():
    router = LLMRouter(gemini_api_key="fake-gemini", groq_api_key="fake-groq")
    gemini_resp = _mock_response(
        {"candidates": [{"content": {"parts": [{"text": "NOTICE: Refund Rs. 1,50,000 within 15 days."}]}}]}
    )
    groq_resp = _mock_response(
        {
            "choices": [
                {
                    "message": {
                        "content": (
                            '{"completeness_score": 82, "ready_to_send": false, '
                            '"missing_details": ["Landlord full address"], '
                            '"contradictions": [], '
                            '"legal_citations_check": ["Karnataka Rent Act, 1999 Section 34"], '
                            '"plain_language_summary": "Demands deposit refund within 15 days."}'
                        )
                    }
                }
            ]
        }
    )
    router._client.post = MagicMock(side_effect=[gemini_resp, groq_resp])

    result = router.draft_and_audit(
        doc_type="Legal Notice",
        facts={"tenant": "Asha", "deposit": "150000"},
        language="English",
    )

    assert result["draft_provider"] == "gemini"
    assert result["audit_provider"] == "groq"
    assert result["audit"]["completeness_score"] == 82
    assert result["audit"]["missing_details"] == ["Landlord full address"]

    audit_call_kwargs = router._client.post.call_args_list[1].kwargs
    assert audit_call_kwargs["json"]["response_format"] == {"type": "json_object"}
    assert audit_call_kwargs["json"]["max_tokens"] == 1024
    assert audit_call_kwargs["json"]["temperature"] == 0.0


def test_analyze_document_bytes_sends_inline_data_and_header_key():
    router = LLMRouter(gemini_api_key="fake-gemini")
    fake_bytes = b"%PDF-1.4 sample agreement"
    fake_resp = _mock_response(
        {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": (
                                    '{"document_type": "Rental Agreement", '
                                    '"summary": "11-month lease with Rs. 1,50,000 deposit.", '
                                    '"key_parties": ["Landlord", "Tenant"], '
                                    '"important_dates": ["2025-01-01"], '
                                    '"amounts": ["Rs. 1,50,000"], '
                                    '"key_clauses": ["15-day notice"], '
                                    '"red_flags": ["No stamp duty receipt"], '
                                    '"recommended_actions": ["Keep bank proof"]}'
                                )
                            }
                        ]
                    }
                }
            ]
        }
    )
    router._client.post = MagicMock(return_value=fake_resp)

    result = router.analyze_document_bytes(
        file_bytes=fake_bytes,
        mime_type="application/pdf",
        user_prompt="Check deposit refund clause",
        language="English",
    )

    assert result["provider"] == "gemini"
    assert result["analysis"]["document_type"] == "Rental Agreement"
    args, kwargs = router._client.post.call_args
    assert "?key=" not in args[0]
    assert kwargs["headers"]["x-goog-api-key"] == "fake-gemini"
    parts = kwargs["json"]["contents"][0]["parts"]
    assert parts[1]["inline_data"]["mime_type"] == "application/pdf"
    assert parts[1]["inline_data"]["data"] == base64.b64encode(fake_bytes).decode("ascii")
    assert kwargs["json"]["generationConfig"]["responseMimeType"] == "application/json"


def test_documents_classify_uses_classification_task():
    documents_mod = _load_route_module("documents_route_under_test", "app/api/routes/documents.py")

    fake_router = MagicMock()
    fake_router.route.return_value = {
        "text": '{"documents": [{"id": "Legal Notice", "reason": "Deposit withheld"}], "resources": [{"id": "dlsa"}]}'
    }
    with patch.object(documents_mod, "get_llm_router", return_value=fake_router):
        result = documents_mod.classify_document(
            documents_mod.ClassifyRequest(description="Landlord kept my deposit")
        )

    assert fake_router.route.call_args.args[0] == TaskType.CLASSIFICATION
    assert result["documents"][0]["id"] == "Legal Notice"


def test_documents_draft_and_audit_and_multimodal_upload():
    documents_mod = _load_route_module("documents_route_features_test", "app/api/routes/documents.py")

    fake_router = MagicMock()
    fake_router.gemini_key = "fake-gemini"
    fake_router.draft_and_audit.return_value = {
        "doc_type": "Legal Notice",
        "content_text": "Notice body",
        "draft_provider": "gemini",
        "draft_model": "gemini-3.5-flash",
        "audit": {"completeness_score": 90, "ready_to_send": True},
        "audit_provider": "groq",
        "audit_model": "openai/gpt-oss-120b",
    }
    fake_router.analyze_document_bytes.return_value = {
        "analysis": {"document_type": "Rental Agreement"},
        "provider": "gemini",
        "model": "gemini-3.5-flash",
    }

    with patch.object(documents_mod, "get_llm_router", return_value=fake_router):
        da_result = documents_mod.draft_and_audit_document(
            documents_mod.DraftAndAuditRequest(doc_type="Legal Notice", facts={"name": "Asha"})
        )
        assert da_result["draft_provider"] == "gemini"
        assert da_result["audit_provider"] == "groq"

        pdf_file = UploadFile(
            file=io.BytesIO(b"%PDF-1.4 data"),
            filename="lease.pdf",
            headers=Headers({"content-type": "application/pdf"}),
        )
        upload_result = asyncio.run(documents_mod.analyze_uploaded_document(pdf_file, "Check rent", "English"))
        assert upload_result["analysis"]["document_type"] == "Rental Agreement"

        bad_file = UploadFile(
            file=io.BytesIO(b"hello"),
            filename="notes.txt",
            headers=Headers({"content-type": "text/plain"}),
        )
        with pytest.raises(HTTPException) as exc:
            asyncio.run(documents_mod.analyze_uploaded_document(bad_file, "", "English"))
        assert exc.value.status_code == 400


def test_guided_intake_uses_summarization_task():
    intake_mod = _load_route_module("guided_intake_route_under_test", "app/api/routes/guided_intake.py")

    fake_router = MagicMock()
    fake_router.route.return_value = {
        "text": "Detailed Karnataka Rent Act analysis.",
        "provider": "gemini",
        "model": "gemini-3.5-flash",
    }
    payload = intake_mod.IntakePayload(
        category="tenant",
        categoryLabel="Tenancy / Rent Dispute",
        answers={"issue": "Landlord refused deposit refund"},
    )
    with patch.object(intake_mod, "get_llm_router", return_value=fake_router):
        result = intake_mod.guided_intake(payload, db=MagicMock())

    assert fake_router.route.call_args.args[0] == TaskType.SUMMARIZATION
    assert result["provider"] == "gemini"


def test_production_settings_requires_jwt_secret_and_no_hardcoded_sarvam_key():
    dev_settings = Settings(_env_file=None, ENVIRONMENT="development")
    assert dev_settings.sarvam_api_key is None

    with pytest.raises(ValidationError):
        Settings(_env_file=None, ENVIRONMENT="production", jwt_secret="change-me-in-production")

    prod_settings = Settings(_env_file=None, ENVIRONMENT="production", jwt_secret="a-strong-random-secret")
    assert prod_settings.jwt_secret == "a-strong-random-secret"


def test_ai_tts_and_asr_return_503_when_sarvam_key_missing():
    ai_mod = _load_route_module("ai_route_security_test", "app/api/routes/ai.py")
    mock_settings = SimpleNamespace(sarvam_api_key=None)

    with patch("app.core.config.get_settings", return_value=mock_settings):
        with pytest.raises(HTTPException) as tts_exc:
            asyncio.run(ai_mod.text_to_speech(ai_mod.TTSRequest(text="Hello")))
        assert tts_exc.value.status_code == 503

        audio = UploadFile(
            file=io.BytesIO(b"RIFF"),
            filename="clip.wav",
            headers=Headers({"content-type": "audio/wav"}),
        )
        with pytest.raises(HTTPException) as asr_exc:
            asyncio.run(ai_mod.speech_to_text(file=audio, language="en-IN"))
        assert asr_exc.value.status_code == 503


def test_workspace_authorizes_owner_admin_and_blocks_other_citizens():
    workspace_mod = _load_route_module("workspace_route_security_test", "app/api/routes/workspace.py")
    owner_id = uuid4()
    other_id = uuid4()
    case_id = uuid4()

    db = MagicMock()
    db.get.return_value = SimpleNamespace(case_id=case_id, user_id=owner_id)

    owner = SimpleNamespace(user_id=owner_id, role="citizen")
    other = SimpleNamespace(user_id=other_id, role="citizen")
    advocate = SimpleNamespace(user_id=other_id, role="advocate")

    assert workspace_mod._authorize_case_access(case_id, owner, db).case_id == case_id
    assert workspace_mod._authorize_case_access(case_id, advocate, db).case_id == case_id

    with pytest.raises(HTTPException) as forbidden:
        workspace_mod._authorize_case_access(case_id, other, db)
    assert forbidden.value.status_code == 403

    db.get.return_value = None
    with pytest.raises(HTTPException) as not_found:
        workspace_mod._authorize_case_access(case_id, owner, db)
    assert not_found.value.status_code == 404
