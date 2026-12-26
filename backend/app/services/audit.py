"""Audit trail + authentication event recording (secrets are scrubbed)."""
import uuid

from sqlalchemy.orm import Session as DbSession

from app.core.logging import scrub_data
from app.models import AuditLog, AuthenticationEvent


def record_audit(
    db: DbSession,
    *,
    action: str,
    organization_id: uuid.UUID | None = None,
    actor_user_id: uuid.UUID | None = None,
    entity_type: str = "",
    entity_id: str = "",
    details: dict | None = None,
    ip: str = "",
) -> None:
    db.add(
        AuditLog(
            organization_id=organization_id, actor_user_id=actor_user_id, action=action,
            entity_type=entity_type, entity_id=str(entity_id), details=scrub_data(details or {}), ip=ip[:64],
        )
    )


def record_auth_event(
    db: DbSession,
    *,
    event_type: str,
    success: bool,
    email: str = "",
    reason: str = "",
    user=None,
    ip: str = "",
    user_agent: str = "",
) -> None:
    db.add(
        AuthenticationEvent(
            organization_id=user.organization_id if user else None,
            user_id=user.id if user else None,
            email_attempted=email[:254], event_type=event_type, success=success, reason=reason[:60],
            ip=ip[:64], user_agent=user_agent[:255],
        )
    )
