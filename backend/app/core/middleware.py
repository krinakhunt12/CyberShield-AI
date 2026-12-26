"""Request-ID, body-size limit and security-header middleware."""
import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

log = logging.getLogger("cybershield.http")
_DOC_PATHS = ("/docs", "/redoc", "/openapi.json")


def install_middleware(app: FastAPI, *, max_body: int, hsts: bool) -> None:
    @app.middleware("http")
    async def _guard(request: Request, call_next):
        request_id = request.headers.get("x-request-id", "")
        request_id = request_id if len(request_id) <= 64 and request_id.isascii() and request_id.replace("-", "").isalnum() else ""
        request.state.request_id = request_id or str(uuid.uuid4())

        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > max_body:
            return JSONResponse(
                {"error": {"code": "payload_too_large", "message": "Request body too large.",
                           "request_id": request.state.request_id, "details": []}},
                status_code=413,
            )

        response = await call_next(request)
        h = response.headers
        h["X-Request-ID"] = request.state.request_id
        h["X-Content-Type-Options"] = "nosniff"
        h["X-Frame-Options"] = "DENY"
        h["Referrer-Policy"] = "no-referrer"
        h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), usb=()"
        h["Cross-Origin-Opener-Policy"] = "same-origin"
        h["Cross-Origin-Resource-Policy"] = "same-site"
        if not request.url.path.startswith(_DOC_PATHS):
            h["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        if request.url.path.startswith("/api/v1/auth"):
            h["Cache-Control"] = "no-store"
        if hsts:
            h["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
        return response
