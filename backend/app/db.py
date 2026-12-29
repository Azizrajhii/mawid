"""Database models and sessions (SQLite locally, Postgres in production)."""
from datetime import date, datetime

from sqlalchemy import JSON, ForeignKey, Index, String, Text, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

from app.config import DATABASE_URL, SERVERLESS


class Base(DeclarativeBase):
    type_annotation_map = {dict: JSON, list: JSON}


class Appointment(Base):
    __tablename__ = "appointments"
    id: Mapped[str] = mapped_column(String(16), primary_key=True)
    practitioner_id: Mapped[str] = mapped_column(String(32))
    service_id: Mapped[str] = mapped_column(String(32))
    start_at: Mapped[datetime]
    end_at: Mapped[datetime]
    patient_name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(20))
    notes: Mapped[str] = mapped_column(String(300), default="")
    channel: Mapped[str] = mapped_column(String(10))  # web | whatsapp | desk
    session_id: Mapped[str] = mapped_column(String(80), default="")  # the conversation that booked it, empty for seed data
    status: Mapped[str] = mapped_column(String(10), default="booked")  # booked | cancelled
    created_at: Mapped[datetime]
    updated_at: Mapped[datetime]
    __table_args__ = (Index("ix_appointments_start", "start_at"), Index("ix_appointments_phone", "phone"))


class SlotLock(Base):
    """One row per 15 minutes of a booked appointment. The primary key makes double booking impossible in the database."""
    __tablename__ = "slot_locks"
    practitioner_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    cell_at: Mapped[datetime] = mapped_column(primary_key=True)
    appointment_id: Mapped[str] = mapped_column(ForeignKey("appointments.id", ondelete="CASCADE"), index=True)


class Conversation(Base):
    __tablename__ = "conversations"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)  # web session id, or "wa:<phone>"
    channel: Mapped[str] = mapped_column(String(10))
    state: Mapped[dict] = mapped_column(default=dict)
    updated_at: Mapped[datetime]


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    conversation_id: Mapped[str] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(10))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime]


class Task(Base):
    """Something a human must do: call a patient back."""
    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    reason: Mapped[str] = mapped_column(String(300))
    phone: Mapped[str] = mapped_column(String(20), default="")
    channel: Mapped[str] = mapped_column(String(10))
    session_id: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime]


class WhatsAppEvent(Base):
    """Message ids already handled: Meta delivers a webhook more than once."""
    __tablename__ = "whatsapp_events"
    message_id: Mapped[str] = mapped_column(String(200), primary_key=True)
    created_at: Mapped[datetime]


class RateHit(Base):
    """Fixed-window counters. In the database because serverless instances share no memory."""
    __tablename__ = "rate_hits"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    window: Mapped[int] = mapped_column(primary_key=True)
    hits: Mapped[int]


class DemoState(Base):
    __tablename__ = "demo_state"
    id: Mapped[int] = mapped_column(primary_key=True)
    seeded_on: Mapped[date]


def make_engine(url: str = DATABASE_URL):
    if not url.startswith("sqlite"):
        # Neon's pooler (PgBouncer) does not keep prepared statements between transactions.
        return create_engine(url, pool_pre_ping=True, pool_size=1 if SERVERLESS else 5, connect_args={"prepare_threshold": None})
    engine = create_engine(url, connect_args={"timeout": 15, "check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _pragmas(conn, _record) -> None:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")

    return engine


engine = make_engine()
SessionLocal = sessionmaker(engine, expire_on_commit=False)
