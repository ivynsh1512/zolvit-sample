"""Cloudflare R2 private document storage, validation, presigned URLs, and lifecycle management."""
from __future__ import annotations

import asyncio
import base64
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional

import boto3
from botocore.config import Config
from fastapi import HTTPException

from config import settings
from database import get_db

logger = logging.getLogger("zolvit.storage")

MAX_DOCUMENT_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

_s3_client = None


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_r2_configured() -> bool:
    return bool(
        settings.R2_ACCESS_KEY_ID
        and settings.R2_SECRET_ACCESS_KEY
        and settings.R2_BUCKET_NAME
        and (settings.R2_ENDPOINT or settings.R2_ACCOUNT_ID)
    )


def get_r2_client():
    """Return singleton S3v4 client configured for Cloudflare R2."""
    global _s3_client
    if not is_r2_configured():
        raise HTTPException(status_code=503, detail="Document storage (R2) is not configured")
    if _s3_client is None:
        endpoint = settings.R2_ENDPOINT or f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
        _s3_client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=settings.R2_ACCESS_KEY_ID,
            aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
            config=Config(signature_version="s3v4"),
            region_name="auto",
        )
    return _s3_client


def sanitize_filename(filename: str) -> str:
    """Strip path traversal and unsafe characters from filenames."""
    base = filename.replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", base).strip("._")
    return (cleaned or "document")[:120]


def validate_file_metadata(content_type: str, file_size: int) -> str:
    """Validate MIME type and file size."""
    mime = (content_type or "").lower().strip()
    if mime not in ALLOWED_MIME_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {mime or 'unknown'}")
    if file_size <= 0 or file_size > MAX_DOCUMENT_BYTES:
        raise HTTPException(status_code=400, detail="File size must be between 1 byte and 5 MB")
    return mime


def validate_magic_bytes(data: bytes, content_type: str) -> None:
    """Verify file signature matches declared MIME type."""
    if content_type == "application/pdf":
        if not data.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="Invalid PDF file signature")
    elif content_type in ("image/jpeg", "image/jpg"):
        if not data.startswith(b"\xff\xd8\xff"):
            raise HTTPException(status_code=400, detail="Invalid JPEG file signature")
    elif content_type == "image/png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(status_code=400, detail="Invalid PNG file signature")
    elif content_type == "image/webp":
        if not (data.startswith(b"RIFF") and data[8:12] == b"WEBP"):
            raise HTTPException(status_code=400, detail="Invalid WebP file signature")


def build_object_key(order_id: str, owner_uid: str, filename: str) -> str:
    safe_name = sanitize_filename(filename)
    return f"orders/{order_id}/{owner_uid}/{uuid.uuid4().hex}_{safe_name}"


async def create_presigned_upload(
    order_id: str,
    owner_uid: str,
    filename: str,
    content_type: str,
    file_size: int,
    required_for: str = "",
) -> Dict[str, Any]:
    """Generate a short-lived presigned PUT URL for R2 and record pending document metadata."""
    mime = validate_file_metadata(content_type, file_size)
    safe_name = sanitize_filename(filename)
    object_key = build_object_key(order_id, owner_uid, safe_name)
    client = get_r2_client()

    upload_url = await asyncio.to_thread(
        client.generate_presigned_url,
        "put_object",
        Params={
            "Bucket": settings.R2_BUCKET_NAME,
            "Key": object_key,
            "ContentType": mime,
        },
        ExpiresIn=300,
    )

    doc_id = str(uuid.uuid4())
    now = utcnow_iso()
    db = get_db()
    doc_record = {
        "id": doc_id,
        "order_id": order_id,
        "owner_uid": owner_uid,
        "object_key": object_key,
        "original_filename": safe_name,
        "required_for": (required_for or safe_name)[:120],
        "content_type": mime,
        "file_size": file_size,
        "status": "pending_upload",
        "deleted_at": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.documents.insert_one(doc_record)
    doc_record.pop("_id", None)
    return {"document": doc_record, "upload_url": upload_url, "expires_in": 300}


async def upload_bytes_to_r2(
    order_id: str,
    owner_uid: str,
    filename: str,
    content_type: str,
    raw_bytes: bytes,
    required_for: str = "",
) -> Dict[str, Any]:
    """Validate magic bytes and upload directly to private R2 bucket."""
    mime = validate_file_metadata(content_type, len(raw_bytes))
    validate_magic_bytes(raw_bytes, mime)
    safe_name = sanitize_filename(filename)
    object_key = build_object_key(order_id, owner_uid, safe_name)
    client = get_r2_client()

    await asyncio.to_thread(
        client.put_object,
        Bucket=settings.R2_BUCKET_NAME,
        Key=object_key,
        Body=raw_bytes,
        ContentType=mime,
    )

    doc_id = str(uuid.uuid4())
    now = utcnow_iso()
    db = get_db()
    doc_record = {
        "id": doc_id,
        "order_id": order_id,
        "owner_uid": owner_uid,
        "object_key": object_key,
        "original_filename": safe_name,
        "required_for": (required_for or safe_name)[:120],
        "content_type": mime,
        "file_size": len(raw_bytes),
        "status": "uploaded",
        "deleted_at": None,
        "created_at": now,
        "updated_at": now,
    }
    await db.documents.insert_one(doc_record)
    doc_record.pop("_id", None)
    return doc_record


async def create_presigned_download(doc: Dict[str, Any], expires_in: int = 300) -> str:
    """Generate short-lived presigned GET URL for an authorized document."""
    client = get_r2_client()
    return await asyncio.to_thread(
        client.generate_presigned_url,
        "get_object",
        Params={"Bucket": settings.R2_BUCKET_NAME, "Key": doc["object_key"]},
        ExpiresIn=expires_in,
    )


async def delete_r2_object(doc: Dict[str, Any]) -> None:
    """Delete object from R2 and mark document record deleted."""
    if is_r2_configured() and doc.get("object_key"):
        client = get_r2_client()
        await asyncio.to_thread(
            client.delete_object, Bucket=settings.R2_BUCKET_NAME, Key=doc["object_key"]
        )
    db = get_db()
    await db.documents.update_one(
        {"id": doc["id"]},
        {"$set": {"status": "deleted", "deleted_at": utcnow_iso(), "updated_at": utcnow_iso()}},
    )


def decode_data_uri(data_uri: str) -> tuple[str, bytes]:
    """Decode base64 data URI into (mime_type, raw_bytes)."""
    if not data_uri.startswith("data:") or ";base64," not in data_uri[:100]:
        raise HTTPException(status_code=400, detail="Invalid data URI")
    header, b64_part = data_uri.split(";base64,", 1)
    mime = header[5:].lower().strip()
    try:
        raw = base64.b64decode(b64_part, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 payload")
    return mime, raw
