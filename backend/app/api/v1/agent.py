"""Endpoints used by the desktop agent (device authentication, not user JWTs)."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session as DbSession

from app.api.deps import get_device
from app.core.config import Settings, get_settings
from app.core.rate_limit import client_ip, rate_limit
from app.database.session import get_db
from app.models import Device
from app.schemas.agent import RegisterIn, RegisterOut, TelemetryAck, TelemetryBatchIn
from app.schemas.common import Message
from app.schemas.inventory import InventoryIn
from app.services import devices as device_service
from app.services import inventory as inventory_service
from app.services import telemetry as telemetry_service

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post("/register", response_model=RegisterOut, status_code=201, dependencies=[Depends(rate_limit("agent-register"))])
def register(body: RegisterIn, request: Request, db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    device, secret = device_service.register_device(db, settings, body, client_ip(request))
    return RegisterOut(device_id=device.id, device_secret=secret, heartbeat_interval_seconds=settings.agent_heartbeat_seconds,
                       telemetry_interval_seconds=settings.agent_telemetry_seconds)


@router.post("/heartbeat", response_model=Message)
def heartbeat(request: Request, device: Device = Depends(get_device), db: DbSession = Depends(get_db)):
    telemetry_service.heartbeat(db, device, client_ip(request))
    return Message(message="ok")


@router.post("/inventory", response_model=Message)
def inventory(body: InventoryIn, device: Device = Depends(get_device), db: DbSession = Depends(get_db)):
    inventory_service.save(db, device, body)
    return Message(message="ok")


@router.post("/telemetry", response_model=TelemetryAck)
def telemetry(body: TelemetryBatchIn, request: Request, device: Device = Depends(get_device), db: DbSession = Depends(get_db), settings: Settings = Depends(get_settings)):
    return telemetry_service.ingest(db, settings, device, body, client_ip(request))
