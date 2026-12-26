"""Real-time alert push. Auth is a first message (token never goes in the URL); Origin is checked (CSWSH)."""
import asyncio
import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from starlette.concurrency import run_in_threadpool

from app.api.deps import resolve_access_token
from app.core.config import get_settings
from app.database.session import get_sessionmaker
from app.services.realtime import hub

router = APIRouter()


def _auth(token: str):
    with get_sessionmaker()() as db:
        p = resolve_access_token(db, get_settings(), token)
        if p is None or not ({"alerts:read", "devices:read"} & p.user.permission_codes):
            return None
        return p.user.organization_id


@router.websocket("/ws/alerts")
async def alerts_socket(ws: WebSocket):
    settings = get_settings()
    origin = ws.headers.get("origin")
    if origin and origin not in settings.cors_origins:
        await ws.close(code=4403)
        return
    await ws.accept()
    try:
        first = await asyncio.wait_for(ws.receive_text(), timeout=5)
        token = json.loads(first).get("token", "")
        org_id = await run_in_threadpool(_auth, token) if isinstance(token, str) else None
    except (asyncio.TimeoutError, ValueError, WebSocketDisconnect, AttributeError):
        org_id = None
    if org_id is None:
        await ws.close(code=4401)
        return
    await ws.send_json({"type": "ready"})
    q = hub.subscribe(org_id)
    try:
        while True:
            sender = asyncio.create_task(q.get())
            receiver = asyncio.create_task(ws.receive_text())  # detects client disconnect / pings
            done, pending = await asyncio.wait({sender, receiver}, return_when=asyncio.FIRST_COMPLETED)
            for t in pending:
                t.cancel()
            if receiver in done:
                receiver.result()  # raises WebSocketDisconnect on close
            if sender in done:
                await ws.send_json(sender.result())
    except WebSocketDisconnect:
        pass
    finally:
        hub.unsubscribe(org_id, q)
