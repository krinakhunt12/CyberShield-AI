"""Store and read device inventory, and derive configuration checks from it."""
from sqlalchemy.orm import Session as DbSession

from app.core import security
from app.models import Device, DeviceInventory
from app.schemas.inventory import InventoryIn
from app.services.realtime import hub

# (key, label, value that passes)
CHECKS = [
    ("firewall_enabled", "Windows Firewall enabled on all profiles", True),
    ("antivirus_realtime", "Defender real-time protection on", True),
    ("secure_boot", "Secure Boot enabled", True),
    ("uac_enabled", "User Account Control enabled", True),
    ("rdp_enabled", "Remote Desktop disabled", False),
]


def save(db: DbSession, device: Device, body: InventoryIn) -> None:
    row = db.get(DeviceInventory, device.id)
    if row is None:
        row = DeviceInventory(device_id=device.id, organization_id=device.organization_id)
        db.add(row)
    row.data, row.collected_at = body.model_dump(mode="json"), security.utcnow()
    db.commit()
    hub.publish(device.organization_id, {"type": "device.updated", "device_id": str(device.id)})


def report(db: DbSession, device: Device) -> dict:
    row = db.get(DeviceInventory, device.id)
    if row is None:
        return {"collected_at": None, "inventory": None, "checks": []}
    found = row.data.get("security", {})
    checks = [
        {"key": key, "label": label, "status": "unknown" if found.get(key) is None else "pass" if found[key] is good else "fail"}
        for key, label, good in CHECKS
    ]
    return {"collected_at": row.collected_at, "inventory": row.data, "checks": checks}
