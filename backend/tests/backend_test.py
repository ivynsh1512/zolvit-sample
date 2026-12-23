"""Backend API test suite for TaxLegal Pro."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://tax-reg-hub.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@taxlegal.in"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def user_session():
    email = f"test_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "Test User", "email": email, "password": "Test@1234", "phone": "9999999999"
    }, timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    return {"token": data["token"], "user": data["user"], "email": email}


# ---------- Health ----------
def test_health():
    r = requests.get(f"{API}/", timeout=10)
    assert r.status_code == 200
    assert "TaxLegal" in r.json().get("message", "")


# ---------- Auth ----------
class TestAuth:
    def test_register_returns_token_and_user(self, user_session):
        assert user_session["token"]
        assert user_session["user"]["role"] == "user"
        assert user_session["user"]["email"] == user_session["email"]

    def test_register_duplicate_email(self, user_session):
        r = requests.post(f"{API}/auth/register", json={
            "name": "Dup", "email": user_session["email"], "password": "x", "phone": ""
        }, timeout=10)
        assert r.status_code == 400

    def test_admin_login_role(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        assert r.status_code == 200
        assert r.json()["role"] == "admin"
        assert r.json()["email"] == ADMIN_EMAIL

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=10)
        assert r.status_code == 401

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=10)
        assert r.status_code == 401


# ---------- Services ----------
class TestServices:
    def test_list_services_15(self):
        r = requests.get(f"{API}/services", timeout=10)
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 15, f"expected 15 services, got {len(items)}"
        # Ensure no _id leaks
        for s in items:
            assert "_id" not in s

    def test_categories_5(self):
        r = requests.get(f"{API}/services/categories", timeout=10)
        assert r.status_code == 200
        cats = r.json()
        assert len(cats) == 5, f"expected 5 categories, got {len(cats)}"
        names = {c["name"] for c in cats}
        assert {"Tax Filing", "GST", "Company Registration", "Licenses", "Intellectual Property"} <= names

    def test_service_by_slug(self):
        r = requests.get(f"{API}/services/itr-salaried", timeout=10)
        assert r.status_code == 200
        assert r.json()["slug"] == "itr-salaried"
        assert r.json()["price"] == 499

    def test_service_tax_reg_hub(self):
        # From review request - might not exist
        r = requests.get(f"{API}/services/tax-reg-hub", timeout=10)
        # Acceptable: either returns details or 404 (not a seeded slug)
        assert r.status_code in (200, 404)


# ---------- Orders ----------
class TestOrders:
    order_id = None

    def test_create_order(self, user_session):
        r = requests.post(f"{API}/orders",
            headers={"Authorization": f"Bearer {user_session['token']}"},
            json={"service_id": "itr-salaried", "documents": [], "notes": "test"},
            timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["status"] == "Order Placed"
        assert data["payment_status"] == "pending"
        assert data["amount"] == 499
        assert data["user_id"] == user_session["user"]["id"]
        TestOrders.order_id = data["id"]

    def test_list_my_orders(self, user_session):
        r = requests.get(f"{API}/orders",
            headers={"Authorization": f"Bearer {user_session['token']}"}, timeout=10)
        assert r.status_code == 200
        orders = r.json()
        assert any(o["id"] == TestOrders.order_id for o in orders)

    def test_get_order_by_id(self, user_session):
        r = requests.get(f"{API}/orders/{TestOrders.order_id}",
            headers={"Authorization": f"Bearer {user_session['token']}"}, timeout=10)
        assert r.status_code == 200
        assert r.json()["id"] == TestOrders.order_id

    def test_orders_require_auth(self):
        r = requests.get(f"{API}/orders", timeout=10)
        assert r.status_code == 401


# ---------- Payments (Mock) ----------
class TestPayments:
    def test_create_payment_order(self, user_session):
        assert TestOrders.order_id
        r = requests.post(f"{API}/payments/create-order",
            headers={"Authorization": f"Bearer {user_session['token']}"},
            json={"order_id": TestOrders.order_id}, timeout=10)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["razorpay_order_id"].startswith("order_MOCK_")
        assert data["amount"] == 499 * 100
        assert data["currency"] == "INR"
        assert data["order_id"] == TestOrders.order_id
        assert "razorpay_key_id" in data

    def test_verify_invalid_signature(self, user_session):
        r = requests.post(f"{API}/payments/verify",
            headers={"Authorization": f"Bearer {user_session['token']}"},
            json={"order_id": TestOrders.order_id, "razorpay_payment_id": "pay_x",
                  "razorpay_signature": "bad_signature"}, timeout=10)
        assert r.status_code == 400

    def test_verify_mock_signature_success(self, user_session):
        r = requests.post(f"{API}/payments/verify",
            headers={"Authorization": f"Bearer {user_session['token']}"},
            json={"order_id": TestOrders.order_id, "razorpay_payment_id": "pay_MOCK_1",
                  "razorpay_signature": "mock_sig_abc123"}, timeout=10)
        assert r.status_code == 200, r.text
        # Verify order advanced
        r2 = requests.get(f"{API}/orders/{TestOrders.order_id}",
            headers={"Authorization": f"Bearer {user_session['token']}"}, timeout=10)
        assert r2.status_code == 200
        o = r2.json()
        assert o["payment_status"] == "paid"
        assert o["status"] == "Documents Received"


# ---------- Admin ----------
class TestAdmin:
    def test_stats(self, admin_token):
        r = requests.get(f"{API}/admin/stats",
            headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        assert r.status_code == 200
        for k in ("total_orders", "paid_orders", "pending_orders", "completed_orders", "total_revenue", "total_users"):
            assert k in r.json()

    def test_admin_orders(self, admin_token):
        r = requests.get(f"{API}/admin/orders",
            headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_update_status(self, admin_token):
        assert TestOrders.order_id
        r = requests.patch(f"{API}/admin/orders/{TestOrders.order_id}/status",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "Under Process", "note": "Processing"}, timeout=10)
        assert r.status_code == 200, r.text
        assert r.json()["status"] == "Under Process"

    def test_admin_invalid_status(self, admin_token):
        r = requests.patch(f"{API}/admin/orders/{TestOrders.order_id}/status",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "Bogus", "note": ""}, timeout=10)
        assert r.status_code == 400

    def test_admin_users(self, admin_token):
        r = requests.get(f"{API}/admin/users",
            headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        assert r.status_code == 200

    def test_admin_endpoints_forbidden_for_user(self, user_session):
        headers = {"Authorization": f"Bearer {user_session['token']}"}
        for url in (f"{API}/admin/stats", f"{API}/admin/orders", f"{API}/admin/users"):
            r = requests.get(url, headers=headers, timeout=10)
            assert r.status_code == 403, f"{url} -> {r.status_code}"
