"""Encrypted storage for the few files an owner explicitly shares with the server.

Files are encrypted with Fernet (AES-128-CBC + HMAC-SHA256, from the
``cryptography`` library). The key comes from VIRAASAT_FILE_ENCRYPTION_KEY and
is never stored next to the ciphertext. In development without a key, a key
file outside the storage directory is created and the setup guide says so.
"""

from __future__ import annotations

import os
import secrets
from pathlib import Path

from cryptography.fernet import Fernet

from ..config import Settings


class FileVault:
    def __init__(self, settings: Settings):
        self.dir = Path(settings.storage_dir).resolve() / "files"
        self.dir.mkdir(parents=True, exist_ok=True)
        key = settings.file_encryption_key
        if not key:
            if settings.is_production:
                raise RuntimeError("VIRAASAT_FILE_ENCRYPTION_KEY is required in production")
            key_path = Path(settings.storage_dir).resolve().parent / "dev-file-key"
            if not key_path.exists():
                key_path.parent.mkdir(parents=True, exist_ok=True)
                key_path.write_bytes(Fernet.generate_key())
                os.chmod(key_path, 0o600)
            key = key_path.read_text().strip()
        self.f = Fernet(key.encode() if isinstance(key, str) else key)

    def put(self, data: bytes) -> str:
        name = secrets.token_hex(16)
        (self.dir / name).write_bytes(self.f.encrypt(data))
        return name

    def get(self, name: str) -> bytes:
        if not name.isalnum():
            raise ValueError("bad storage key")
        return self.f.decrypt((self.dir / name).read_bytes())

    def delete(self, name: str) -> None:
        if name.isalnum():
            p = self.dir / name
            if p.exists():
                p.unlink()
