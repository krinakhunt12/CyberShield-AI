"""Local agent configuration and storage paths. The device secret is NOT in config.json (see core/secrets.py)."""
import json
import os
import platform
from dataclasses import asdict, dataclass, field
from pathlib import Path
from urllib.parse import urlparse

AGENT_VERSION = "0.2.0"


def home_dir() -> Path:
    base = os.environ.get("CYBERSHIELD_AGENT_HOME")
    if base:
        p = Path(base)
    elif platform.system() == "Windows":
        p = Path(os.environ.get("APPDATA", str(Path.home()))) / "CyberShieldAgent"
    else:
        p = Path.home() / ".cybershield-agent"
    p.mkdir(parents=True, exist_ok=True)
    return p


def validate_server_url(url: str) -> str:
    """Telemetry must travel over HTTPS; plain HTTP is accepted only for a loopback development server."""
    u = urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname:
        raise ValueError("Server URL must look like https://host[:port]")
    if u.scheme == "http" and u.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError("Refusing plain HTTP to a non-local server. Use https://")
    return url.rstrip("/")


@dataclass
class AgentConfig:
    server_url: str
    device_id: str
    device_uid: str
    telemetry_interval: int = 15  # seconds: CPU/RAM/disk
    heartbeat_interval: int = 30
    process_interval: int = 120  # process snapshot
    connection_interval: int = 60  # network connection metadata snapshot
    usb_poll_interval: int = 6
    inventory_interval: int = 3600  # hardware/software inventory; 0 turns it off
    max_processes: int = 300
    max_connections: int = 500
    batch_max_age: int = 15
    queue_max_batches: int = 2000
    synthetic: bool = False
    enabled_modules: list[str] = field(default_factory=lambda: ["metrics", "processes", "network", "usb"])

    @staticmethod
    def path() -> Path:
        return home_dir() / "config.json"

    def save(self) -> None:
        p = self.path()
        p.write_text(json.dumps(asdict(self), indent=2))

    @classmethod
    def load(cls) -> "AgentConfig":
        p = cls.path()
        if not p.exists():
            raise FileNotFoundError("Agent is not enrolled. Run: python main.py enroll --server URL --token TOKEN")
        data = json.loads(p.read_text())
        data["server_url"] = validate_server_url(data["server_url"])
        return cls(**{k: v for k, v in data.items() if k in cls.__dataclass_fields__})
