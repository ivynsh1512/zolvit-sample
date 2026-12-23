"""Strict Pydantic schemas for request validation and response serialization."""
from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class FirebaseSyncRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default="", max_length=20)
    referral_code: Optional[str] = Field(default=None, max_length=32)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)


class PasswordResetRequest(BaseModel):
    email: EmailStr


class AdminBootstrapRequest(BaseModel):
    bootstrap_secret: str = Field(..., min_length=16)


class AdminRoleAssignRequest(BaseModel):
    role: Literal["user", "customer", "expert", "support", "admin"]


class UserOut(BaseModel):
    id: str
    firebase_uid: Optional[str] = None
    name: str
    email: str
    phone: str = ""
    role: str
    email_verified: bool = False
    referral_code: Optional[str] = None
    wallet_balance: int = 0


class PushTokenUpdate(BaseModel):
    push_token: str = Field(..., min_length=10, max_length=256)


class DocumentMetadataIn(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., max_length=160)
    required_for: str = Field(default="", max_length=120)
    object_key: Optional[str] = Field(default=None, max_length=300)
    uri: Optional[str] = Field(default=None, max_length=2000)
    type: Optional[str] = Field(default=None, max_length=20)
    size: Optional[int] = Field(default=None, ge=0, le=5 * 1024 * 1024)
    mime: Optional[str] = Field(default=None, max_length=80)


class OrderCreate(BaseModel):
    service_id: str = Field(..., min_length=1, max_length=120)
    documents: List[DocumentMetadataIn] = Field(default_factory=list, max_length=20)
    notes: Optional[str] = Field(default="", max_length=1000)
    apply_credits: bool = False


class OrderStatusUpdate(BaseModel):
    status: Literal[
        "Order Placed",
        "Documents Received",
        "Under Process",
        "Filed / Submitted",
        "Completed",
    ]
    note: Optional[str] = Field(default="", max_length=500)


class DocumentsUpdate(BaseModel):
    documents: List[DocumentMetadataIn] = Field(..., max_length=20)


class PresignedUploadRequest(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)
    filename: str = Field(..., min_length=1, max_length=160)
    content_type: str = Field(..., min_length=3, max_length=80)
    file_size: int = Field(..., ge=1, le=5 * 1024 * 1024)
    required_for: str = Field(default="", max_length=120)


class Base64UploadRequest(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)
    filename: str = Field(..., min_length=1, max_length=160)
    required_for: str = Field(default="", max_length=120)
    data_uri: str = Field(..., min_length=20)


class PaymentCreateOrderRequest(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)


class PaymentVerify(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=120)
    razorpay_payment_id: str = Field(..., min_length=4, max_length=120)
    razorpay_signature: str = Field(..., min_length=16, max_length=256)


class ConsultationRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=10, max_length=20)
    email: Optional[EmailStr] = None
    service_interest: Optional[str] = Field(default="", max_length=160)
    message: Optional[str] = Field(default="", max_length=1000)


class ConsultationStatusUpdate(BaseModel):
    status: Literal["new", "contacted", "scheduled", "converted", "closed"]


class SupportTicketCreate(BaseModel):
    subject: str = Field(..., min_length=3, max_length=160)
    message: str = Field(..., min_length=5, max_length=2000)
    order_id: Optional[str] = Field(default=None, max_length=120)


class SupportTicketUpdate(BaseModel):
    status: Literal["open", "in_progress", "resolved", "closed"]
    note: Optional[str] = Field(default="", max_length=1000)


class ExpertCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(..., min_length=2, max_length=40)
    specialization: str = Field(..., min_length=2, max_length=160)
    email: Optional[str] = Field(default="", max_length=160)
    phone: Optional[str] = Field(default="", max_length=20)
    bio: Optional[str] = Field(default="", max_length=1000)


class ExpertUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[str] = Field(default=None, min_length=2, max_length=40)
    specialization: Optional[str] = Field(default=None, min_length=2, max_length=160)
    email: Optional[str] = Field(default=None, max_length=160)
    phone: Optional[str] = Field(default=None, max_length=20)
    bio: Optional[str] = Field(default=None, max_length=1000)
    available: Optional[bool] = None


class AssignExpert(BaseModel):
    expert_id: str = Field(..., min_length=1, max_length=120)


class ChatMessage(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)


class ServiceUpsert(BaseModel):
    slug: str = Field(..., min_length=2, max_length=80)
    category: str = Field(..., min_length=2, max_length=80)
    name: str = Field(..., min_length=2, max_length=160)
    short_desc: str = Field(..., min_length=2, max_length=300)
    description: str = Field(..., min_length=2, max_length=3000)
    price: int = Field(..., ge=0)
    original_price: int = Field(..., ge=0)
    timeline: str = Field(..., min_length=2, max_length=80)
    inclusions: List[str] = Field(default_factory=list)
    documents_required: List[str] = Field(default_factory=list)
    faqs: List[Dict[str, Any]] = Field(default_factory=list)
    icon: str = "FileText"
    featured: bool = False
    popular: bool = False


class ServicePatch(BaseModel):
    category: Optional[str] = Field(default=None, max_length=80)
    name: Optional[str] = Field(default=None, max_length=160)
    short_desc: Optional[str] = Field(default=None, max_length=300)
    description: Optional[str] = Field(default=None, max_length=3000)
    price: Optional[int] = Field(default=None, ge=0)
    original_price: Optional[int] = Field(default=None, ge=0)
    timeline: Optional[str] = Field(default=None, max_length=80)
    inclusions: Optional[List[str]] = None
    documents_required: Optional[List[str]] = None
    faqs: Optional[List[Dict[str, Any]]] = None
    icon: Optional[str] = None
    featured: Optional[bool] = None
    popular: Optional[bool] = None
