"""Iteration 2 backend tests: referral, wallet, notifications, documents, push token, apply_credits."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://tax-reg-hub.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@taxlegal.in"
ADMIN_PASSWORD = "admin123"
ADMIN_REFERRAL_CODE = "ADMIN001"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200
    return r.json()["token"]


@pytest.fixture(scope="module")
def user_no_ref():
    """User registered WITHOUT referral code."""
    email = f"test_noref_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "NoRef User", "email": email, "password": "Test@1234", "phone": "9000000001"
    }, timeout=15)
    assert r.status_code == 200
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


@pytest.fixture(scope="module")
def user_with_ref():
    """User registered WITH ADMIN001 referral code (admin as referrer)."""
    email = f"test_ref_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "Ref User", "email": email, "password": "Test@1234",
        "phone": "9000000002", "referral_code": ADMIN_REFERRAL_CODE
    }, timeout=15)
    assert r.status_code == 200
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Referral Registration ----------
class TestReferralSignup:
    def test_no_code_zero_credit(self, user_no_ref):
        assert user_no_ref["user"]["wallet_balance"] == 0
        assert user_no_ref["user"]["referral_code"] is not None
        assert len(user_no_ref["user"]["referral_code"]) >= 4  # name prefix + 3 digits

    def test_with_valid_code_gives_50(self, user_with_ref):
        assert user_with_ref["user"]["wallet_balance"] == 50
        assert user_with_ref["user"]["referral_code"] is not None

    def test_invalid_code_still_registers_with_zero(self):
        email = f"test_bad_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/auth/register", json={
            "name": "Bad Ref", "email": email, "password": "Test@1234",
            "phone": "9000000003", "referral_code": "INVALID_XYZ_999"
        }, timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["wallet_balance"] == 0

    def test_me_returns_referral_and_balance(self, user_with_ref):
        r = requests.get(f"{API}/auth/me", headers=_auth(user_with_ref["token"]), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["referral_code"] is not None
        assert d["wallet_balance"] == 50


# ---------- Referral & Wallet GET endpoints ----------
class TestReferralEndpoint:
    def test_referral_shape(self, user_with_ref):
        r = requests.get(f"{API}/users/me/referral", headers=_auth(user_with_ref["token"]), timeout=10)
        assert r.status_code == 200
        d = r.json()
        for k in ("code", "wallet_balance", "referral_reward", "referee_bonus",
                  "referees", "total_referees", "successful_paid"):
            assert k in d, f"missing key {k}"
        assert d["referral_reward"] == 100
        assert d["referee_bonus"] == 50
        assert d["wallet_balance"] == 50

    def test_wallet_shape(self, user_with_ref):
        r = requests.get(f"{API}/users/me/wallet", headers=_auth(user_with_ref["token"]), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["balance"] == 50
        assert isinstance(d["transactions"], list)
        # welcome bonus txn exists
        assert any(t["type"] == "credit" and t["amount"] == 50 for t in d["transactions"])

    def test_admin_sees_referees(self, admin_token, user_with_ref):
        r = requests.get(f"{API}/users/me/referral", headers=_auth(admin_token), timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["code"] == ADMIN_REFERRAL_CODE
        # At least includes our new ref user
        emails = {ref["email"] for ref in d["referees"]}
        assert user_with_ref["email"] in emails


# ---------- Orders with apply_credits ----------
class TestApplyCredits:
    def test_apply_credits_reduces_amount(self, user_with_ref):
        # Service price 499; user has 50 credits → should pay 449, credits deducted
        r = requests.post(f"{API}/orders",
            headers=_auth(user_with_ref["token"]),
            json={"service_id": "itr-salaried", "documents": [], "apply_credits": True},
            timeout=10)
        assert r.status_code == 200
        o = r.json()
        assert o["base_amount"] == 499
        assert o["credits_used"] == 50
        assert o["amount"] == 449
        assert o["payment_status"] == "pending"

        # wallet now 0
        w = requests.get(f"{API}/users/me/wallet", headers=_auth(user_with_ref["token"]), timeout=10).json()
        assert w["balance"] == 0

    def test_zero_credits_by_default(self, user_no_ref):
        r = requests.post(f"{API}/orders",
            headers=_auth(user_no_ref["token"]),
            json={"service_id": "itr-salaried", "documents": []},
            timeout=10)
        assert r.status_code == 200
        o = r.json()
        assert o["credits_used"] == 0
        assert o["amount"] == 499


# ---------- Referrer reward on FIRST paid order ONLY ----------
class TestReferrerReward:
    def test_first_paid_order_credits_referrer(self, user_with_ref, admin_token):
        # Admin balance before
        before = requests.get(f"{API}/auth/me", headers=_auth(admin_token), timeout=10).json()["wallet_balance"]

        # Create fresh order for referred user (no credits to keep math simple)
        r = requests.post(f"{API}/orders",
            headers=_auth(user_with_ref["token"]),
            json={"service_id": "msme", "documents": [], "apply_credits": False},
            timeout=10)
        assert r.status_code == 200
        order_id = r.json()["id"]

        # Pay it with mock signature
        v = requests.post(f"{API}/payments/verify",
            headers=_auth(user_with_ref["token"]),
            json={"order_id": order_id, "razorpay_payment_id": "pay_MOCK_first",
                  "razorpay_signature": "mock_sig_first"}, timeout=10)
        assert v.status_code == 200

        after = requests.get(f"{API}/auth/me", headers=_auth(admin_token), timeout=10).json()["wallet_balance"]
        assert after == before + 100, f"admin should get +100 (was {before}, now {after})"

    def test_second_paid_order_no_extra_reward(self, user_with_ref, admin_token):
        before = requests.get(f"{API}/auth/me", headers=_auth(admin_token), timeout=10).json()["wallet_balance"]

        r = requests.post(f"{API}/orders",
            headers=_auth(user_with_ref["token"]),
            json={"service_id": "msme", "documents": [], "apply_credits": False},
            timeout=10)
        order_id = r.json()["id"]
        v = requests.post(f"{API}/payments/verify",
            headers=_auth(user_with_ref["token"]),
            json={"order_id": order_id, "razorpay_payment_id": "pay_MOCK_second",
                  "razorpay_signature": "mock_sig_second"}, timeout=10)
        assert v.status_code == 200

        after = requests.get(f"{API}/auth/me", headers=_auth(admin_token), timeout=10).json()["wallet_balance"]
        assert after == before, f"no extra reward on subsequent orders (before {before}, after {after})"


# ---------- Documents PATCH ----------
class TestDocuments:
    def test_update_documents(self, user_no_ref):
        r = requests.post(f"{API}/orders",
            headers=_auth(user_no_ref["token"]),
            json={"service_id": "gst-registration", "documents": []}, timeout=10)
        assert r.status_code == 200
        oid = r.json()["id"]

        docs = [
            {"name": "PAN Card", "url": "file://pan.jpg", "type": "image"},
            {"name": "Aadhaar", "url": "file://aadhaar.pdf", "type": "pdf"},
        ]
        p = requests.patch(f"{API}/orders/{oid}/documents",
            headers=_auth(user_no_ref["token"]),
            json={"documents": docs}, timeout=10)
        assert p.status_code == 200
        assert p.json()["count"] == 2

        g = requests.get(f"{API}/orders/{oid}", headers=_auth(user_no_ref["token"]), timeout=10)
        assert len(g.json()["documents"]) == 2

    def test_update_documents_forbidden_other_user(self, user_no_ref, user_with_ref):
        r = requests.post(f"{API}/orders",
            headers=_auth(user_no_ref["token"]),
            json={"service_id": "itr-salaried", "documents": []}, timeout=10)
        oid = r.json()["id"]
        p = requests.patch(f"{API}/orders/{oid}/documents",
            headers=_auth(user_with_ref["token"]),
            json={"documents": []}, timeout=10)
        assert p.status_code == 403


# ---------- Push Token ----------
class TestPushToken:
    def test_save_push_token(self, user_no_ref):
        r = requests.post(f"{API}/users/push-token",
            headers=_auth(user_no_ref["token"]),
            json={"push_token": "ExponentPushToken[test-abc-123]"}, timeout=10)
        assert r.status_code == 200
        assert r.json()["status"] == "ok"


# ---------- Notifications ----------
class TestNotifications:
    def test_notifications_generated_on_status_change(self, admin_token, user_no_ref):
        # Create + pay an order for user_no_ref
        r = requests.post(f"{API}/orders",
            headers=_auth(user_no_ref["token"]),
            json={"service_id": "iec", "documents": []}, timeout=10)
        oid = r.json()["id"]
        requests.post(f"{API}/payments/verify",
            headers=_auth(user_no_ref["token"]),
            json={"order_id": oid, "razorpay_payment_id": "pay_x",
                  "razorpay_signature": "mock_sig_x"}, timeout=10)

        # Admin updates status → should create notification for user
        u = requests.patch(f"{API}/admin/orders/{oid}/status",
            headers=_auth(admin_token),
            json={"status": "Under Process", "note": "Starting work"}, timeout=10)
        assert u.status_code == 200

        # Give background task a moment
        import time; time.sleep(1)

        n = requests.get(f"{API}/notifications", headers=_auth(user_no_ref["token"]), timeout=10)
        assert n.status_code == 200
        d = n.json()
        assert isinstance(d["items"], list)
        assert d["unread"] >= 1
        # at least one notification mentions Under Process
        assert any("Under Process" in (i.get("title", "") + i.get("body", "")) for i in d["items"])

    def test_mark_read(self, user_no_ref):
        r = requests.post(f"{API}/notifications/mark-read",
            headers=_auth(user_no_ref["token"]), timeout=10)
        assert r.status_code == 200
        n = requests.get(f"{API}/notifications", headers=_auth(user_no_ref["token"]), timeout=10)
        assert n.json()["unread"] == 0

    def test_notifications_require_auth(self):
        r = requests.get(f"{API}/notifications", timeout=10)
        assert r.status_code == 401


# ---------- Apply credits → amount 0 → auto paid ----------
class TestAutoPaidWhenZero:
    def test_full_credits_auto_paid(self, admin_token):
        """Use admin wallet (already has credits from referral test) — if enough, order with apply_credits auto-paid."""
        # Find a cheap service (msme = 499). Admin wallet likely has >= 100 from referral reward.
        me = requests.get(f"{API}/auth/me", headers=_auth(admin_token), timeout=10).json()
        if me["wallet_balance"] < 499:
            pytest.skip(f"admin wallet {me['wallet_balance']} < 499, cannot test auto-paid")
        r = requests.post(f"{API}/orders",
            headers=_auth(admin_token),
            json={"service_id": "msme", "documents": [], "apply_credits": True}, timeout=10)
        assert r.status_code == 200
        o = r.json()
        assert o["amount"] == 0
        assert o["credits_used"] == 499
        assert o["payment_status"] == "paid"
