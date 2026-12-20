from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.models.domain import AdvocateAvailability, AdvocateProfile
from app.scripts.seed_demo_advocates import seed_demo_advocates


def test_seed_demo_advocates_creates_bios_and_idempotent_slots():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        stats1 = seed_demo_advocates(db=db, force=True)
        assert stats1["profiles_created"] == 10
        assert stats1["slots_created"] == 90

        pranav = db.scalar(
            select(AdvocateProfile).where(AdvocateProfile.bar_council_number == "DEMO-KSBC-2026-0001")
        )
        assert pranav is not None
        assert pranav.bio and "Pranav Nayak" in pranav.bio
        slots = db.scalars(
            select(AdvocateAvailability).where(AdvocateAvailability.advocate_id == pranav.id)
        ).all()
        assert len(slots) == 9

        # Customize bio and mark one slot booked; re-running must not duplicate or overwrite
        pranav.bio = "Custom edited bio"
        slots[0].is_available = False
        db.commit()

        stats2 = seed_demo_advocates(db=db, force=True)
        assert stats2["slots_created"] == 0
        db.refresh(pranav)
        db.refresh(slots[0])
        assert pranav.bio == "Custom edited bio"
        assert slots[0].is_available is False
    finally:
        db.close()
        engine.dispose()
