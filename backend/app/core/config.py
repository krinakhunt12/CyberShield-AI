"""Application settings, loaded from environment variables / .env (never hard-coded)."""
import secrets
from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from pydantic import field_validator

_INSECURE_DEFAULT_KEY = "dev-only-insecure-key-change-me-0123456789abcdef"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    app_name: str = "CyberShield AI"
    enable_docs: bool | None = None  # default: on except in production

    # --- database -------------------------------------------------------
    database_url: str = "sqlite:///./cybershield.db"

    # --- secrets / tokens ----------------------------------------------
    secret_key: SecretStr = SecretStr(_INSECURE_DEFAULT_KEY)
    jwt_issuer: str = "cybershield-ai"
    jwt_audience: str = "cybershield-web"
    access_token_minutes: int = Field(15, ge=1, le=60)
    refresh_token_days: int = Field(7, ge=1, le=30)
    password_reset_minutes: int = Field(30, ge=5, le=120)

    # --- cookies / CORS -------------------------------------------------
    cookie_secure: bool = False  # forced True in production
    refresh_cookie_name: str = "cs_refresh"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    frontend_url: str = "http://localhost:5173"

    # --- abuse protection ----------------------------------------------
    max_failed_logins: int = Field(5, ge=3, le=20)
    lockout_minutes: int = Field(15, ge=1, le=1440)
    rate_limit_login: int = 10  # requests per window per IP
    rate_limit_sensitive: int = 5  # register / forgot / reset
    rate_limit_window_seconds: int = 60
    max_request_body_bytes: int = 1_048_576

    # --- devices / telemetry ---------------------------------------------
    online_threshold_seconds: int = 90
    agent_heartbeat_seconds: int = 30
    agent_telemetry_seconds: int = 15
    telemetry_retention_days: int = Field(7, ge=1, le=365)
    alert_dedupe_minutes: int = 15
    domain_lookup: bool = True  # reverse DNS for the dashboard domain view (queries your DNS resolver)

    # --- password policy -------------------------------------------------
    password_min_length: int = Field(12, ge=8)

    # --- bootstrap / mail ----------------------------------------------
    auto_seed: bool = True
    first_superadmin_email: str | None = None
    first_superadmin_password: SecretStr | None = None
    first_organization_name: str = "Default Organization"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_from: str = "no-reply@cybershield.local"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v):
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("cors_origins")
    @classmethod
    def _no_wildcard(cls, v):
        if any(o == "*" for o in v):
            raise ValueError("CORS wildcard origin is not allowed (credentials are used)")
        return v

    @model_validator(mode="after")
    def _production_guards(self):
        if self.environment == "production":
            key = self.secret_key.get_secret_value()
            if key == _INSECURE_DEFAULT_KEY or len(key) < 32:
                raise ValueError("SECRET_KEY must be set to a random value of >= 32 chars in production")
            self.cookie_secure = True
        elif self.secret_key.get_secret_value() in ("", _INSECURE_DEFAULT_KEY):
            # Never sign tokens with an empty or publicly known key. Ephemeral: set SECRET_KEY to persist sessions.
            self.secret_key = SecretStr(secrets.token_urlsafe(48))
        if self.enable_docs is None:
            self.enable_docs = self.environment != "production"
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
