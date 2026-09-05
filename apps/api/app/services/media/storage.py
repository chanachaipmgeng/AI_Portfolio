from __future__ import annotations

import logging
import mimetypes
import re
import uuid
from pathlib import Path

from fastapi import UploadFile

from app.core.settings import Settings

logger = logging.getLogger(__name__)

ALLOWED_MIME = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
}

_SAFE_NAME = re.compile(r"[^a-zA-Z0-9._-]+")


def ensure_media_root(settings: Settings) -> Path:
    root = settings.media_root_path
    root.mkdir(parents=True, exist_ok=True)
    return root


def sanitize_filename(name: str) -> str:
    base = Path(name).name
    cleaned = _SAFE_NAME.sub("-", base).strip(".-")
    return cleaned[:180] or "upload"


def sniff_mime(content: bytes, filename: str, declared: str | None) -> str | None:
    declared = (declared or "").split(";")[0].strip().lower()
    if declared in ALLOWED_MIME:
        return declared
    # Magic-byte sniff for common raster types
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"GIF87a") or content.startswith(b"GIF89a"):
        return "image/gif"
    if len(content) >= 12 and content[0:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    if len(content) >= 12 and content[4:8] == b"ftyp":
        return "video/mp4"
    if content.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    head = content.lstrip()[:256].lower()
    if head.startswith(b"<svg") or b"<svg" in head[:64]:
        return "image/svg+xml"
    guessed, _ = mimetypes.guess_type(filename)
    if guessed and guessed in ALLOWED_MIME:
        return guessed
    return None


async def store_upload(file: UploadFile, settings: Settings) -> tuple[str, str, str, int]:
    """Returns (original_filename, stored_name, mime_type, size_bytes)."""
    root = ensure_media_root(settings)
    raw = await file.read()
    if len(raw) > settings.media_max_bytes:
        raise ValueError(f"File exceeds {settings.media_max_bytes} bytes")
    if not raw:
        raise ValueError("Empty file")

    original = sanitize_filename(file.filename or "upload")
    mime = sniff_mime(raw, original, file.content_type)
    if mime is None:
        raise ValueError("Unsupported media type")

    ext = ALLOWED_MIME[mime]
    stored = f"{uuid.uuid4().hex}{ext}"
    path = root / stored
    path.write_bytes(raw)
    return original, stored, mime, len(raw)


def delete_stored_file(stored_name: str, settings: Settings) -> None:
    path = settings.media_root_path / stored_name
    try:
        if path.is_file() and path.resolve().is_relative_to(settings.media_root_path.resolve()):
            path.unlink(missing_ok=True)
    except Exception:  # noqa: BLE001
        logger.exception("Failed to delete media file %s", stored_name)


def public_url(stored_name: str, settings: Settings) -> str:
    prefix = settings.media_url_prefix.rstrip("/")
    return f"{prefix}/{stored_name}"
