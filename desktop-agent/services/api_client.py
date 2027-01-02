"""HTTP client for the CyberShield backend. TLS verification stays ON (httpx default)."""
import httpx

from core.config import AGENT_VERSION


class SendResult:
    OK, RETRY, DROP, UNAUTHORIZED = "ok", "retry", "drop", "unauthorized"


class ApiClient:
    def __init__(self, server_url: str, device_id: str | None = None, secret: str | None = None, timeout: float = 15.0,
                 transport: httpx.BaseTransport | None = None):
        headers = {"User-Agent": f"CyberShieldAgent/{AGENT_VERSION}"}
        if device_id and secret:
            headers["Authorization"] = f"Device {device_id}.{secret}"
        self._c = httpx.Client(base_url=f"{server_url}/api/v1", headers=headers, timeout=timeout, transport=transport)

    def register(self, token: str, device_uid: str, hostname: str, os_info: str, synthetic: bool = False) -> dict:
        r = self._c.post("/agent/register", json={
            "enrollment_token": token, "device_uid": device_uid, "hostname": hostname, "os_info": os_info,
            "agent_version": AGENT_VERSION, "synthetic": synthetic,
        })
        if r.status_code != 201:
            try:
                msg = r.json()["error"]["message"]
            except Exception:
                msg = f"HTTP {r.status_code}"
            raise RuntimeError(f"Registration failed: {msg}")
        return r.json()

    def heartbeat(self) -> str:
        return self._classify(lambda: self._c.post("/agent/heartbeat"))

    def send_inventory(self, payload: dict) -> str:
        return self._classify(lambda: self._c.post("/agent/inventory", json=payload))

    def send_batch(self, payload: dict) -> str:
        return self._classify(lambda: self._c.post("/agent/telemetry", json=payload))

    @staticmethod
    def _classify(call) -> str:
        try:
            r = call()
        except httpx.HTTPError:
            return SendResult.RETRY  # server down / network error: keep data, retry with backoff
        if r.status_code == 200:
            return SendResult.OK
        if r.status_code in (401, 403):
            return SendResult.UNAUTHORIZED  # revoked or bad credentials: stop hammering the server
        if r.status_code in (400, 413, 422):
            return SendResult.DROP  # poison batch: retrying can never succeed
        return SendResult.RETRY  # 429 / 5xx

    def close(self) -> None:
        self._c.close()
