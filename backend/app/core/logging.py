"""Structured JSON logging with secret scrubbing."""
import json
import logging
import re
from typing import Any

SENSITIVE_KEYS = ("password", "passwd", "secret", "token", "authorization", "cookie", "api_key", "apikey")
_REDACTED = "[REDACTED]"
_KV_PATTERN = re.compile(
    r"(?i)(" + "|".join(SENSITIVE_KEYS) + r")(\"?\s*[:=]\s*\"?)([^\s\",;&}]+)"
)
_BEARER_PATTERN = re.compile(r"(?i)(bearer\s+)[A-Za-z0-9\-._~+/]+=*")


def scrub_text(text: str) -> str:
    text = _BEARER_PATTERN.sub(r"\1" + _REDACTED, text)
    return _KV_PATTERN.sub(lambda m: f"{m.group(1)}{m.group(2)}{_REDACTED}", text)


def scrub_data(value: Any) -> Any:
    """Recursively redact values whose key looks sensitive (used for audit details)."""
    if isinstance(value, dict):
        return {
            k: (_REDACTED if any(s in str(k).lower() for s in SENSITIVE_KEYS) else scrub_data(v))
            for k, v in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [scrub_data(v) for v in value]
    if isinstance(value, str):
        return scrub_text(value)
    return value


class ScrubFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = scrub_text(record.getMessage())
        record.args = ()
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": self.formatTime(record, "%Y-%m-%dT%H:%M:%S%z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for extra in ("request_id", "path", "status", "method"):
            if hasattr(record, extra):
                payload[extra] = getattr(record, extra)
        if record.exc_info:
            payload["exception"] = scrub_text(self.formatException(record.exc_info))
        return json.dumps(payload)


def configure_logging(level: int = logging.INFO) -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    handler.addFilter(ScrubFilter())
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level)
    # Development-only mail logger deliberately bypasses scrubbing (see services/email.py).
    dev = logging.getLogger("cybershield.devmail")
    dev.propagate = False
    dev_handler = logging.StreamHandler()
    dev_handler.setFormatter(logging.Formatter("DEV-MAIL %(message)s"))
    dev.handlers = [dev_handler]
