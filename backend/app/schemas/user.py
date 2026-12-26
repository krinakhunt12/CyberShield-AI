import uuid
from datetime import datetime
from typing import Literal

from pydantic import EmailStr, Field, field_validator

from app.schemas.common import ORMModel, StrictModel


class UserOut(ORMModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    email: str
    full_name: str
    status: str
    role: str | None = None
    permissions: list[str] = []
    organization_name: str | None = None
    last_login_at: datetime | None = None
    created_at: datetime

    @classmethod
    def from_user(cls, u) -> "UserOut":
        return cls(
            id=u.id, organization_id=u.organization_id, email=u.email, full_name=u.full_name, status=u.status,
            role=u.role_name, permissions=sorted(u.permission_codes), organization_name=u.organization.name,
            last_login_at=u.last_login_at, created_at=u.created_at,
        )


RoleLiteral = Literal["super_admin", "security_admin", "employee"]


class UserCreate(StrictModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=1, max_length=128)
    role: RoleLiteral = "employee"
    organization_id: uuid.UUID | None = None  # only honoured for super admins

    @field_validator("email", mode="after")
    @classmethod
    def _lower(cls, v: str) -> str:
        return v.lower()


class UserApprove(StrictModel):
    role: RoleLiteral = "employee"


class OrganizationCreate(StrictModel):
    name: str = Field(min_length=2, max_length=120)
    code: str = Field(min_length=2, max_length=40, pattern=r"^[a-z0-9][a-z0-9-]*$")


class OrganizationOut(ORMModel):
    id: uuid.UUID
    name: str
    code: str
    is_active: bool
    created_at: datetime


class AuditLogOut(ORMModel):
    id: uuid.UUID
    organization_id: uuid.UUID | None
    actor_user_id: uuid.UUID | None
    action: str
    entity_type: str
    entity_id: str
    details: dict
    ip: str
    created_at: datetime
