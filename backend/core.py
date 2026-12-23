"""Shared core: env loading, clients, DB, helpers, deps, models, constants."""
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import bcrypt
import jwt
import logging
import secrets
import string
import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import httpx
import razorpay
import resend
from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr

logger = logging.getLogger("taxlegal")

# ----------------------- Clients -----------------------
mongo_url = os.environ['MONGO_URL']
mongo_client = AsyncIOMotorClient(mongo_url)
db = mongo_client[os.environ['DB_NAME']]

RZP_KEY_ID = os.environ.get("RAZORPAY_KEY_ID", "")
RZP_KEY_SECRET = os.environ.get("RAZORPAY_KEY_SECRET", "")
rzp_client = None
if RZP_KEY_ID and RZP_KEY_SECRET and not RZP_KEY_ID.endswith("MOCK_KEY_ID"):
    rzp_client = razorpay.Client(auth=(RZP_KEY_ID, RZP_KEY_SECRET))

RESEND_KEY = os.environ.get("RESEND_API_KEY", "")
RESEND_FROM = os.environ.get("RESEND_FROM", "TaxLegal Pro <onboarding@resend.dev>")
if RESEND_KEY and not RESEND_KEY.startswith("re_MOCK"):
    resend.api_key = RESEND_KEY

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]
security = HTTPBearer(auto_error=False)

REFERRAL_REWARD = 100
REFEREE_BONUS = 50
ORDER_STAGES = ["Order Placed", "Documents Received", "Under Process", "Filed / Submitted", "Completed"]


# ----------------------- Helpers -----------------------
def utcnow():
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {"sub": user_id, "email": email, "role": role,
               "exp": utcnow() + timedelta(days=7), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def gen_referral_code(name: str) -> str:
    base = "".join(c for c in name.upper() if c.isalpha())[:4] or "USER"
    suffix = "".join(secrets.choice(string.digits) for _ in range(3))
    return f"{base}{suffix}"


def payment_token(order_id: str, user_id: str) -> str:
    return jwt.encode({"oid": order_id, "uid": user_id,
                       "exp": utcnow() + timedelta(minutes=30), "kind": "pay"},
                      JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_payment_token(token: str) -> dict:
    try:
        d = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if d.get("kind") != "pay":
            raise ValueError("bad kind")
        return d
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid payment token: {e}")


# ----------------------- Auth deps -----------------------
async def get_current_user(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


async def get_admin_user(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


# ----------------------- Email + Push -----------------------
async def send_email(to: str, subject: str, body: str):
    """Send via Resend if configured, else log to db.email_logs."""
    body_html = f"<div style='font-family:sans-serif;max-width:560px;color:#09090b'>{body.replace(chr(10), '<br>')}</div>"
    provider = "mock"
    err = None
    if RESEND_KEY and not RESEND_KEY.startswith("re_MOCK"):
        try:
            resp = await asyncio.to_thread(resend.Emails.send, {
                "from": RESEND_FROM, "to": [to], "subject": subject,
                "html": body_html, "text": body,
            })
            provider = "resend"
            logger.info(f"[EMAIL RESEND] → {to} | {subject} | id={resp.get('id') if isinstance(resp, dict) else resp}")
        except Exception as e:
            err = str(e)
            logger.error(f"[EMAIL RESEND ERROR] → {to} | {err}")
    if provider == "mock":
        logger.info(f"[EMAIL MOCK] → {to} | Subject: {subject}\n{body[:200]}")
    await db.email_logs.insert_one({
        "id": str(uuid.uuid4()), "to": to, "subject": subject, "body": body,
        "sent_at": utcnow().isoformat(), "provider": provider, "error": err,
    })


# Backwards-compat alias used in many places
send_email_mock = send_email


async def send_push_to_user(user_id: str, title: str, body: str, data: dict = None):
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        return
    await db.notifications.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "title": title, "body": body,
        "data": data or {}, "read": False, "created_at": utcnow().isoformat(),
    })
    push_token_ = user.get("push_token")
    if not push_token_ or not push_token_.startswith("ExponentPushToken"):
        return
    payload = {"to": push_token_, "title": title, "body": body, "data": data or {},
               "sound": "default", "priority": "high"}
    try:
        async with httpx.AsyncClient(timeout=10.0) as c:
            r = await c.post("https://exp.host/--/api/v2/push/send", json=payload,
                             headers={"Accept": "application/json", "Content-Type": "application/json"})
            logger.info(f"[PUSH] {user_id} → status {r.status_code}")
    except Exception as e:
        logger.error(f"[PUSH ERROR] {user_id} → {e}")


# ----------------------- Models -----------------------
class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    password: str
    phone: Optional[str] = ""
    referral_code: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    role: str
    referral_code: Optional[str] = None
    wallet_balance: int = 0


class AuthResponse(BaseModel):
    token: str
    user: UserOut


class OrderCreate(BaseModel):
    service_id: str
    documents: List[dict] = []
    notes: Optional[str] = ""
    apply_credits: bool = False


class OrderStatusUpdate(BaseModel):
    status: str
    note: Optional[str] = ""


class PaymentVerify(BaseModel):
    order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class DocumentsUpdate(BaseModel):
    documents: List[dict]


class PushTokenUpdate(BaseModel):
    push_token: str


class OTPRequest(BaseModel):
    phone: str


class OTPVerify(BaseModel):
    phone: str
    otp: str
    name: Optional[str] = None
    referral_code: Optional[str] = None


class ConsultationRequest(BaseModel):
    name: str
    phone: str
    email: Optional[str] = ""
    service_interest: Optional[str] = ""
    message: Optional[str] = ""


class ExpertCreate(BaseModel):
    name: str
    role: str
    specialization: str
    email: Optional[str] = ""
    phone: Optional[str] = ""
    bio: Optional[str] = ""


class AssignExpert(BaseModel):
    expert_id: str


class ChatMessage(BaseModel):
    text: str


class ServiceUpsert(BaseModel):
    slug: str
    category: str
    name: str
    short_desc: str
    description: str
    price: int
    original_price: int
    timeline: str
    inclusions: List[str]
    documents_required: List[str]
    faqs: List[dict] = []
    icon: str = "FileText"
    featured: bool = False
    popular: bool = False
