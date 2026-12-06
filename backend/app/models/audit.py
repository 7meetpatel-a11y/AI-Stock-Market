"""
Audit log model for tracking important actions.
"""
from datetime import datetime, UTC
from typing import Optional
from sqlalchemy import (
    String,
    DateTime,
    ForeignKey,
    Index,
    Text,
    JSON,
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
import uuid

from app.core.database import Base
from app.models.user import User


class AuditLog(Base):
    """Audit log for tracking important system and user actions."""

    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    resource_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)

    # Request info
    ip_address: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    request_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)

    # Changes
    old_values: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)
    new_values: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

    # Result
    status: Mapped[str] = mapped_column(String(20), default="success", nullable=False)  # success, failure
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Metadata
    metadata_json: Mapped[Optional[str]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
        nullable=False,
        index=True,
    )

    __table_args__ = (
        Index("ix_audit_logs_user_action_created", "user_id", "action", desc("created_at")),
        Index("ix_audit_logs_resource_created", "resource_type", "resource_id", desc("created_at")),
        Index("ix_audit_logs_request_id", "request_id"),
    )