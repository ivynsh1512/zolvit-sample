"""Comprehensive security, Razorpay, Resend, RBAC, R2, and workflow unit/integration tests."""
from __future__ import annotations

import hashlib
import hmac
import json
import sys
import time
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from services.email_templates import extract_first_name, render_email
from services.email_service import verify_resend_webhook_signature
from services.razorpay_service import (
    build_invoice_payload,
    verify_payment_signature_hmac,
    verify_webhook_signature,
)
from services.storage_r2 import sanitize_filename, validate_magic_bytes


def test_extract_first_name_personalization():
    assert extract_first_name("Rahul Sharma") == "Rahul"
    assert extract_first_name("  Priya   Devi  ") == "Priya"
    assert extract_first_name("") == "there"
    assert extract_first_name(None) == "there"


def test_all_25_email_templates_render_safely():
    keys = [
        "welcome", "registration", "email_verification", "password_reset",
        "new_service_request", "application_received", "order_created",
        "payment_initiated", "payment_successful", "payment_failed",
        "invoice_generated", "expert_assigned", "processing_started",
        "documents_required", "documents_uploaded", "status_changed",
        "application_completed", "consultation_booked", "consultation_reminder",
        "support_received", "support_updated", "referral_reward",
        "wallet_credit", "security_alert", "account_deleted",
    ]
    for k in keys:
        rendered = render_email(
            k,
            "Rahul Sharma",
            {
                "service_name": "GST Registration",
                "order_id": "ord-12345678",
                "order_ref": "ORD-1234",
                "amount": 1499,
                "status": "Under Process",
                "invoice_no": "INV-12345678",
                "ticket_ref": "TCK-1234",
                "expert_name": "CA Anita",
                "referral_code": "RAHU1234",
            },
        )
        assert "Hi Rahul," in rendered.html
        assert "Hi Rahul," in rendered.text
        assert rendered.subject
        assert "onboarding@resend.dev" not in rendered.sender


def test_razorpay_rejects_mock_signatures_and_verifies_hmac():
    with patch("services.razorpay_service.settings.RAZORPAY_KEY_SECRET", "rzp_test_secret_123"):
        assert verify_payment_signature_hmac("order_123", "pay_456", "mock_sig_anything") is False
        msg = b"order_123|pay_456"
        valid_sig = hmac.new(b"rzp_test_secret_123", msg, hashlib.sha256).hexdigest()
        assert verify_payment_signature_hmac("order_123", "pay_456", valid_sig) is True
        assert verify_payment_signature_hmac("order_123", "pay_456", "tampered") is False


def test_razorpay_webhook_signature_verification():
    body = b'{"event":"payment.captured"}'
    with patch("services.razorpay_service.settings.RAZORPAY_WEBHOOK_SECRET", "wh_secret_abc"):
        sig = hmac.new(b"wh_secret_abc", body, hashlib.sha256).hexdigest()
        assert verify_webhook_signature(body, sig) is True
        assert verify_webhook_signature(body, "invalid") is False


def test_resend_webhook_signature_verification():
    body = b'{"type":"email.delivered","data":{"email_id":"re_123"}}'
    ts = str(int(time.time()))
    svix_id = "msg_123"
    secret = "whsec_dGVzdF9zZWNyZXRfa2V5"
    import base64
    raw_key = base64.b64decode("dGVzdF9zZWNyZXRfa2V5")
    signed = f"{svix_id}.{ts}.".encode("utf-8") + body
    sig = base64.b64encode(hmac.new(raw_key, signed, hashlib.sha256).digest()).decode("utf-8")
    with patch("services.email_service.settings.RESEND_WEBHOOK_SECRET", secret):
        assert verify_resend_webhook_signature(body, svix_id, ts, f"v1,{sig}") is True
        assert verify_resend_webhook_signature(body, svix_id, ts, "v1,bad") is False


def test_r2_filename_sanitization_and_magic_bytes():
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename("pan card (1).pdf") == "pan_card__1_.pdf"

    validate_magic_bytes(b"%PDF-1.4 sample", "application/pdf")
    validate_magic_bytes(b"\xff\xd8\xff\xe0jpg", "image/jpeg")
    validate_magic_bytes(b"\x89PNG\r\n\x1a\npng", "image/png")

    with pytest.raises(HTTPException):
        validate_magic_bytes(b"MZ_EXECUTABLE", "application/pdf")


def test_invoice_never_invents_fake_gstin():
    order = {
        "id": "12345678-aaaa-bbbb-cccc-1234567890ab",
        "service_name": "ITR Filing",
        "amount": 499,
        "base_amount": 499,
        "credits_used": 0,
        "user_name": "Rahul Sharma",
        "user_email": "rahul@example.com",
        "updated_at": "2026-01-01T00:00:00Z",
    }
    inv = build_invoice_payload(order)
    assert inv["company"]["gstin"] is None
    assert inv["company"]["name"] != "TaxLegal Pro Pvt Ltd"
