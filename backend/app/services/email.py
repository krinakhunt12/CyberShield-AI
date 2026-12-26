"""Mail delivery. Development prints reset links to the console; production needs SMTP."""
import logging
import smtplib
from email.message import EmailMessage

from app.core.config import Settings

log = logging.getLogger(__name__)
devmail = logging.getLogger("cybershield.devmail")


def send_password_reset(settings: Settings, to_email: str, token: str) -> None:
    link = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
    if settings.smtp_host:
        msg = EmailMessage()
        msg["Subject"] = "CyberShield AI password reset"
        msg["From"] = settings.smtp_from
        msg["To"] = to_email
        msg.set_content(
            f"A password reset was requested for your CyberShield AI account.\n\nReset link (valid "
            f"{settings.password_reset_minutes} minutes, single use):\n{link}\n\nIf this wasn't you, ignore this email."
        )
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as s:
                s.starttls()
                if settings.smtp_username and settings.smtp_password:
                    s.login(settings.smtp_username, settings.smtp_password.get_secret_value())
                s.send_message(msg)
        except Exception:  # never fail the request (and never reveal account existence)
            log.error("Failed to send password reset email")
    elif settings.environment == "development":
        devmail.info("password reset for %s: %s", to_email, link)
    else:
        log.warning("Password reset requested but SMTP is not configured; email not sent")
