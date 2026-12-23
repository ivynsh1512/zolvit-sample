"""Private R2 document upload, download authorization, and lifecycle management."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException

from auth.firebase_auth import ADMIN_ROLES, get_current_user, log_audit_event
from database import get_db
from schemas import Base64UploadRequest, PresignedUploadRequest
from services.email_service import enqueue_and_send_email
from services.storage_r2 import (
    create_presigned_download,
    create_presigned_upload,
    decode_data_uri,
    delete_r2_object,
    upload_bytes_to_r2,
)

router = APIRouter(prefix="/documents", tags=["documents"])


@router.post("/presign-upload")
async def presign_document_upload(
    body: PresignedUploadRequest, user: dict = Depends(get_current_user)
):
    """Authorize and issue a short-lived R2 presigned PUT URL for an order document."""
    db = get_db()
    order = await db.orders.find_one({"id": body.order_id}, {"_id": 0, "user_id": 1})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    return await create_presigned_upload(
        order_id=body.order_id,
        owner_uid=user.get("firebase_uid") or user["id"],
        filename=body.filename,
        content_type=body.content_type,
        file_size=body.file_size,
        required_for=body.required_for,
    )


@router.post("/upload")
async def upload_document_direct(
    body: Base64UploadRequest,
    bg: BackgroundTasks,
    user: dict = Depends(get_current_user),
):
    """Validate magic bytes and store document privately in Cloudflare R2."""
    db = get_db()
    order = await db.orders.find_one(
        {"id": body.order_id}, {"_id": 0, "id": 1, "user_id": 1, "service_name": 1}
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order["user_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")

    mime, raw_bytes = decode_data_uri(body.data_uri)
    doc_record = await upload_bytes_to_r2(
        order_id=body.order_id,
        owner_uid=user.get("firebase_uid") or user["id"],
        filename=body.filename,
        content_type=mime,
        raw_bytes=raw_bytes,
        required_for=body.required_for,
    )
    await log_audit_event(
        user.get("firebase_uid") or user["id"],
        "document_uploaded",
        "document",
        doc_record["id"],
        {"order_id": body.order_id, "size": doc_record["file_size"]},
    )
    bg.add_task(
        enqueue_and_send_email,
        "documents_uploaded",
        user["email"],
        user["name"],
        f"doc_up:{doc_record['id']}",
        {
            "order_id": body.order_id,
            "order_ref": body.order_id[:8].upper(),
            "service_name": order["service_name"],
            "document_count": 1,
        },
    )
    return doc_record


@router.get("/{document_id}/download-url")
async def get_document_download_url(
    document_id: str, user: dict = Depends(get_current_user)
):
    """Return a short-lived presigned download URL after verifying ownership or admin role."""
    db = get_db()
    doc = await db.documents.find_one(
        {"id": document_id, "deleted_at": None}, {"_id": 0}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    owner_uid = doc.get("owner_uid")
    is_owner = owner_uid in {user.get("firebase_uid"), user["id"]}
    if not is_owner and user.get("role") not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Forbidden")

    url = await create_presigned_download(doc, expires_in=300)
    await log_audit_event(
        user.get("firebase_uid") or user["id"],
        "document_downloaded",
        "document",
        document_id,
        {"order_id": doc["order_id"]},
    )
    return {"download_url": url, "expires_in": 300}


@router.delete("/{document_id}")
async def delete_document(document_id: str, user: dict = Depends(get_current_user)):
    db = get_db()
    doc = await db.documents.find_one(
        {"id": document_id, "deleted_at": None}, {"_id": 0}
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    owner_uid = doc.get("owner_uid")
    is_owner = owner_uid in {user.get("firebase_uid"), user["id"]}
    if not is_owner and user.get("role") not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Forbidden")

    await delete_r2_object(doc)
    await log_audit_event(
        user.get("firebase_uid") or user["id"],
        "document_deleted",
        "document",
        document_id,
        {"order_id": doc["order_id"]},
    )
    return {"status": "deleted"}
