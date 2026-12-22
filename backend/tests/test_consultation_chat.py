import importlib.util
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.models.domain import (
    AdvocateAvailability,
    AdvocateProfile,
    AuditLog,
    ConsultationAppointment,
    ConsultationMessage,
    Notification,
    User,
)
from app.schemas.consultation import ConsultationMessageCreate


def _load_consultations_module():
    path = Path(__file__).resolve().parents[1] / "app/api/routes/consultations.py"
    spec = importlib.util.spec_from_file_location("consultations_route_under_test", path)
    module = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(module)
    return module


consultations_mod = _load_consultations_module()


def _fake_request():
    return SimpleNamespace(client=SimpleNamespace(host="127.0.0.1"))


@pytest.fixture
def chat_env():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()

    citizen = User(
        user_id=uuid4(),
        name="Asha Citizen",
        email="asha@example.com",
        password_hash="hashed",
        role="citizen",
        district="Bengaluru",
        language_pref="English",
    )
    other_citizen = User(
        user_id=uuid4(),
        name="Other Citizen",
        email="other@example.com",
        password_hash="hashed",
        role="citizen",
        district="Mysuru",
        language_pref="English",
    )
    adv_user = User(
        user_id=uuid4(),
        name="Adv. Kiran Rao",
        email="kiran@example.com",
        password_hash="hashed",
        role="advocate",
        district="Bengaluru",
        language_pref="English",
    )
    other_adv_user = User(
        user_id=uuid4(),
        name="Adv. Other",
        email="other_adv@example.com",
        password_hash="hashed",
        role="advocate",
        district="Bengaluru",
        language_pref="English",
    )
    db.add_all([citizen, other_citizen, adv_user, other_adv_user])
    db.flush()

    adv_profile = AdvocateProfile(
        id=uuid4(),
        user_id=adv_user.user_id,
        full_name="Adv. Kiran Rao",
        bar_council_number="KAR/1234/2018",
        verification_status="VERIFIED",
        district="Bengaluru",
        city="Bengaluru",
        specializations=["Property"],
        languages=["English", "Kannada"],
    )
    other_adv_profile = AdvocateProfile(
        id=uuid4(),
        user_id=other_adv_user.user_id,
        full_name="Adv. Other",
        bar_council_number="KAR/9999/2019",
        verification_status="VERIFIED",
        district="Bengaluru",
        city="Bengaluru",
        specializations=["Criminal"],
        languages=["English"],
    )
    db.add_all([adv_profile, other_adv_profile])
    db.flush()

    slot = AdvocateAvailability(
        id=uuid4(),
        advocate_id=adv_profile.id,
        date="2026-12-22",
        start_time="10:00",
        end_time="10:30",
        is_available=False,
    )
    db.add(slot)
    db.flush()

    confirmed = ConsultationAppointment(
        id=uuid4(),
        citizen_id=citizen.user_id,
        advocate_id=adv_profile.id,
        availability_id=slot.id,
        legal_category="Property",
        case_summary="Deposit withheld by landlord",
        consultation_mode="ONLINE",
        appointment_date="2026-12-22",
        start_time="10:00",
        end_time="10:30",
        status="CONFIRMED",
    )
    pending = ConsultationAppointment(
        id=uuid4(),
        citizen_id=citizen.user_id,
        advocate_id=adv_profile.id,
        availability_id=slot.id,
        legal_category="Property",
        case_summary="Pending consultation",
        consultation_mode="ONLINE",
        appointment_date="2026-12-23",
        start_time="11:00",
        end_time="11:30",
        status="PENDING",
    )
    completed = ConsultationAppointment(
        id=uuid4(),
        citizen_id=citizen.user_id,
        advocate_id=adv_profile.id,
        availability_id=slot.id,
        legal_category="Property",
        case_summary="Completed consultation",
        consultation_mode="ONLINE",
        appointment_date="2026-12-10",
        start_time="11:00",
        end_time="11:30",
        status="COMPLETED",
    )
    db.add_all([confirmed, pending, completed])
    db.commit()

    yield {
        "db": db,
        "citizen": citizen,
        "other_citizen": other_citizen,
        "adv_user": adv_user,
        "other_adv_user": other_adv_user,
        "confirmed": confirmed,
        "pending": pending,
        "completed": completed,
    }
    db.close()
    engine.dispose()


def test_full_chat_persistence_read_receipts_notifications_and_export(chat_env):
    db = chat_env["db"]
    citizen = chat_env["citizen"]
    adv_user = chat_env["adv_user"]
    appt = chat_env["confirmed"]

    # 1. Citizen sends message
    msg1 = consultations_mod.send_consultation_message(
        appt.id,
        ConsultationMessageCreate(message_text="  Namaskara sir, I uploaded the rental agreement.  "),
        _fake_request(),
        db=db,
        current_user=citizen,
    )
    assert msg1.sender_role == "CITIZEN"
    assert msg1.sender_name == "Asha Citizen"
    assert msg1.message_text == "Namaskara sir, I uploaded the rental agreement."
    assert msg1.read_at is None

    # Privacy-safe notification sent to advocate (does NOT leak message content)
    adv_notifs = db.query(Notification).filter(Notification.user_id == adv_user.user_id).all()
    assert len(adv_notifs) == 1
    assert "rental agreement" not in adv_notifs[0].message.lower()

    # Audit log recorded
    audits = db.query(AuditLog).filter(AuditLog.user_id == citizen.user_id).all()
    assert any("consultations.send_message" in a.action for a in audits)

    # 2. Advocate reads messages → marks citizen's message as read
    history_adv = consultations_mod.list_consultation_messages(appt.id, db=db, current_user=adv_user)
    assert len(history_adv) == 1
    assert history_adv[0].read_at is not None

    # 3. Advocate replies
    msg2 = consultations_mod.send_consultation_message(
        appt.id,
        ConsultationMessageCreate(message_text="Thank you, I will review the deposit clause today."),
        _fake_request(),
        db=db,
        current_user=adv_user,
    )
    assert msg2.sender_role == "ADVOCATE"
    assert msg2.read_at is None

    citizen_notifs = db.query(Notification).filter(Notification.user_id == citizen.user_id).all()
    assert len(citizen_notifs) == 1
    assert "deposit clause" not in citizen_notifs[0].message.lower()

    # 4. Citizen reads full history chronologically → advocate's message marked read
    history_cit = consultations_mod.list_consultation_messages(appt.id, db=db, current_user=citizen)
    assert [m.message_text for m in history_cit] == [
        "Namaskara sir, I uploaded the rental agreement.",
        "Thank you, I will review the deposit clause today.",
    ]
    assert all(m.read_at is not None for m in history_cit)

    # Confirm persisted in DB table
    assert db.query(ConsultationMessage).filter(ConsultationMessage.appointment_id == appt.id).count() == 2

    # 5. Export full transcript
    export_resp = consultations_mod.export_consultation_messages(appt.id, db=db, current_user=citizen)
    assert export_resp.media_type == "text/plain; charset=utf-8"
    assert "attachment;" in export_resp.headers["content-disposition"]
    body = export_resp.body.decode("utf-8")
    assert "Asha Citizen (CITIZEN)" in body
    assert "Adv. Kiran Rao (ADVOCATE)" in body
    assert "Namaskara sir, I uploaded the rental agreement." in body
    assert "Thank you, I will review the deposit clause today." in body


def test_chat_authorization_and_status_gates(chat_env):
    db = chat_env["db"]
    citizen = chat_env["citizen"]
    other_citizen = chat_env["other_citizen"]
    other_adv_user = chat_env["other_adv_user"]
    confirmed = chat_env["confirmed"]
    pending = chat_env["pending"]
    completed = chat_env["completed"]

    # Unauthorized citizen & advocate blocked with 403
    for stranger in (other_citizen, other_adv_user):
        with pytest.raises(HTTPException) as exc:
            consultations_mod.list_consultation_messages(confirmed.id, db=db, current_user=stranger)
        assert exc.value.status_code == 403
        with pytest.raises(HTTPException) as exc2:
            consultations_mod.send_consultation_message(
                confirmed.id,
                ConsultationMessageCreate(message_text="Snooping"),
                _fake_request(),
                db=db,
                current_user=stranger,
            )
        assert exc2.value.status_code == 403
        with pytest.raises(HTTPException) as exc3:
            consultations_mod.export_consultation_messages(confirmed.id, db=db, current_user=stranger)
        assert exc3.value.status_code == 403

    # Missing consultation → 404
    with pytest.raises(HTTPException) as not_found:
        consultations_mod.list_consultation_messages(uuid4(), db=db, current_user=citizen)
    assert not_found.value.status_code == 404

    # PENDING consultation → 400 (locked until CONFIRMED)
    with pytest.raises(HTTPException) as pending_exc:
        consultations_mod.list_consultation_messages(pending.id, db=db, current_user=citizen)
    assert pending_exc.value.status_code == 400
    with pytest.raises(HTTPException) as pending_send:
        consultations_mod.send_consultation_message(
            pending.id,
            ConsultationMessageCreate(message_text="Hello early"),
            _fake_request(),
            db=db,
            current_user=citizen,
        )
    assert pending_send.value.status_code == 400

    # Blank whitespace message → 400
    with pytest.raises(HTTPException) as blank_exc:
        consultations_mod.send_consultation_message(
            confirmed.id,
            ConsultationMessageCreate(message_text="    "),
            _fake_request(),
            db=db,
            current_user=citizen,
        )
    assert blank_exc.value.status_code == 400

    # COMPLETED consultation still allows chat & history access
    msg = consultations_mod.send_consultation_message(
        completed.id,
        ConsultationMessageCreate(message_text="Thank you for the consultation!"),
        _fake_request(),
        db=db,
        current_user=citizen,
    )
    assert msg.message_text == "Thank you for the consultation!"


def test_unread_counts_pdf_export_and_ai_copilot(chat_env):
    db = chat_env["db"]
    citizen = chat_env["citizen"]
    adv_user = chat_env["adv_user"]
    appt = chat_env["confirmed"]

    consultations_mod.send_consultation_message(
        appt.id,
        ConsultationMessageCreate(message_text="Please review the rental agreement I will upload by Friday."),
        _fake_request(),
        db=db,
        current_user=citizen,
    )
    consultations_mod.send_consultation_message(
        appt.id,
        ConsultationMessageCreate(message_text="Sure, I will draft the 15-day legal notice after reviewing."),
        _fake_request(),
        db=db,
        current_user=citizen,
    )

    # Advocate has 2 unread messages; citizen has 0
    adv_unread = consultations_mod.get_unread_message_counts(db=db, current_user=adv_user)
    assert adv_unread["total_unread"] == 2
    assert adv_unread["counts"][str(appt.id)] == 2

    cit_unread = consultations_mod.get_unread_message_counts(db=db, current_user=citizen)
    assert cit_unread["total_unread"] == 0

    # Reading clears unread counts
    consultations_mod.list_consultation_messages(appt.id, db=db, current_user=adv_user)
    adv_unread_after = consultations_mod.get_unread_message_counts(db=db, current_user=adv_user)
    assert adv_unread_after["total_unread"] == 0

    # PDF export generates valid PDF bytes
    pdf_resp = consultations_mod.export_consultation_messages_pdf(appt.id, db=db, current_user=citizen)
    assert pdf_resp.media_type == "application/pdf"
    assert pdf_resp.body.startswith(b"%PDF-")
    assert ".pdf" in pdf_resp.headers["content-disposition"]

    # AI Co-Pilot endpoints (work smoothly even with offline fallback)
    summary = consultations_mod.ai_summarize_consultation_chat(
        appt.id, consultations_mod.ChatAIPayload(language="English"), db=db, current_user=citizen
    )
    assert "summary" in summary and isinstance(summary["key_facts"], list)

    tasks = consultations_mod.ai_extract_chat_tasks(
        appt.id, consultations_mod.ChatAIPayload(language="English"), db=db, current_user=citizen
    )
    assert len(tasks["tasks"]) >= 1
    assert {"title", "owner", "priority"}.issubset(tasks["tasks"][0].keys())

    replies = consultations_mod.ai_suggest_chat_replies(
        appt.id, consultations_mod.ChatAIPayload(language="English"), db=db, current_user=adv_user
    )
    assert len(replies["suggestions"]) == 3
