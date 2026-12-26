from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session as DbSession

from app.api.deps import client_info, csrf_guard, current_user
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limit
from app.database.session import get_db
from app.models import User
from app.schemas.auth import (
    ChangePasswordRequest, ForgotPasswordRequest, LoginRequest, RegisterRequest, ResetPasswordRequest, TokenResponse,
)
from app.schemas.common import Message
from app.schemas.user import UserOut
from app.services import auth as svc
from app.services.auth import ClientInfo, IssuedSession

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE_PATH = "/api/v1/auth"


def _set_cookie(response: Response, settings: Settings, token: str) -> None:
    response.set_cookie(
        settings.refresh_cookie_name, token, max_age=settings.refresh_token_days * 86400, httponly=True,
        secure=settings.cookie_secure, samesite="strict", path=COOKIE_PATH,
    )


def _clear_cookie(response: Response, settings: Settings) -> None:
    response.delete_cookie(settings.refresh_cookie_name, path=COOKIE_PATH, httponly=True, secure=settings.cookie_secure, samesite="strict")


def _token_response(issued: IssuedSession) -> TokenResponse:
    return TokenResponse(access_token=issued.access_token, expires_in=issued.expires_in, user=UserOut.from_user(issued.user))


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(rate_limit("login", "login"))])
def login(body: LoginRequest, response: Response, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    issued = svc.login(db, settings, body.email, body.password, client)
    _set_cookie(response, settings, issued.refresh_token)
    return _token_response(issued)


@router.post("/refresh", response_model=TokenResponse, dependencies=[Depends(csrf_guard), Depends(rate_limit("refresh", "login"))])
def refresh(request: Request, response: Response, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    issued = svc.refresh(db, settings, request.cookies.get(settings.refresh_cookie_name), client)
    _set_cookie(response, settings, issued.refresh_token)
    return _token_response(issued)


@router.post("/logout", response_model=Message, dependencies=[Depends(csrf_guard)])
def logout(request: Request, response: Response, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.logout(db, request.cookies.get(settings.refresh_cookie_name), client)
    _clear_cookie(response, settings)
    return Message(message="Logged out.")


@router.post("/logout-all", response_model=Message)
def logout_all(response: Response, user: User = Depends(current_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.logout_all(db, user, client)
    _clear_cookie(response, settings)
    return Message(message="All sessions revoked.")


@router.post("/register-request", status_code=202, response_model=Message, dependencies=[Depends(rate_limit("register"))])
def register_request(body: RegisterRequest, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.register_request(db, settings, email=body.email, full_name=body.full_name, password=body.password, org_code=body.organization_code, client=client)
    return Message(message="If the details are valid, your request has been submitted for administrator approval.")


@router.post("/forgot-password", status_code=202, response_model=Message, dependencies=[Depends(rate_limit("forgot"))])
def forgot_password(body: ForgotPasswordRequest, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.forgot_password(db, settings, body.email, client)
    return Message(message="If an account exists for that email, a reset link has been sent.")


@router.post("/reset-password", response_model=Message, dependencies=[Depends(rate_limit("reset"))])
def reset_password(body: ResetPasswordRequest, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.reset_password(db, settings, body.token, body.new_password, client)
    return Message(message="Password updated. Please sign in.")


@router.post("/change-password", response_model=Message)
def change_password(body: ChangePasswordRequest, response: Response, user: User = Depends(current_user), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings), client: ClientInfo = Depends(client_info)):
    svc.change_password(db, settings, user, body.current_password, body.new_password, client)
    _clear_cookie(response, settings)
    return Message(message="Password changed. Please sign in again.")
