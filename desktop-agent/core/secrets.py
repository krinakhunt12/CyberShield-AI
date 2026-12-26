"""Protects the device secret at rest. Windows: DPAPI (bound to the current user). Elsewhere: 0600 file (dev only)."""
import os
import platform
import ctypes
from ctypes import wintypes

from core.config import home_dir


class _Blob(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]


def _blob(data: bytes) -> tuple[_Blob, ctypes.Array]:
    buf = ctypes.create_string_buffer(data, len(data))
    return _Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), buf


def _dpapi(data: bytes, protect: bool) -> bytes:
    inp, _keep = _blob(data)
    out = _Blob()
    fn = ctypes.windll.crypt32.CryptProtectData if protect else ctypes.windll.crypt32.CryptUnprotectData  # type: ignore[attr-defined]
    ok = fn(ctypes.byref(inp), None, None, None, None, 0, ctypes.byref(out))
    if not ok:
        raise OSError("DPAPI operation failed")
    try:
        return ctypes.string_at(out.pbData, out.cbData)
    finally:
        ctypes.windll.kernel32.LocalFree(out.pbData)  # type: ignore[attr-defined]


def _path():
    return home_dir() / "secret.bin"


def save_secret(secret: str) -> None:
    raw = secret.encode()
    data = _dpapi(raw, True) if platform.system() == "Windows" else raw
    p = _path()
    p.write_bytes(data)
    if platform.system() != "Windows":
        os.chmod(p, 0o600)


def load_secret() -> str:
    data = _path().read_bytes()
    return (_dpapi(data, False) if platform.system() == "Windows" else data).decode()


def delete_secret() -> None:
    _path().unlink(missing_ok=True)
