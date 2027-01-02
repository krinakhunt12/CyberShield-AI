"""Read-only view of non-secret platform configuration. Values are changed in the server environment."""
from fastapi import APIRouter, Depends

from app.api.deps import current_user
from app.core.config import Settings, get_settings
from app.models import User

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("")
def read_settings(_: User = Depends(current_user), s: Settings = Depends(get_settings)):
    return {
        "app_name": s.app_name, "environment": s.environment,
        "online_threshold_seconds": s.online_threshold_seconds, "agent_heartbeat_seconds": s.agent_heartbeat_seconds,
        "agent_telemetry_seconds": s.agent_telemetry_seconds, "telemetry_retention_days": s.telemetry_retention_days,
        "alert_dedupe_minutes": s.alert_dedupe_minutes, "domain_lookup": s.domain_lookup,
        "password_min_length": s.password_min_length, "max_failed_logins": s.max_failed_logins, "lockout_minutes": s.lockout_minutes,
        "access_token_minutes": s.access_token_minutes, "email_configured": bool(s.smtp_host),
    }
