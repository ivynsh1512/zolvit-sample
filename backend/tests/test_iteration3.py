"""Iteration 3 backend tests: OTP, Packages/Knowledge/Testimonials, Consultations,
Experts, Order-Assign, Admin Services CRUD, Chat, Invoice, Admin Analytics."""
import os
import uuid
import time
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@taxlegal.in"
ADMIN_PASSWORD = "admin123"


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def regular_user():
    email = f"test_it3_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "It3 User", "email": email, "password": "Test@1234", "phone": "9111111111"
    }, timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


@pytest.fixture(scope="module")
def other_user():
    email = f"test_it3b_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/auth/register", json={
        "name": "Other", "email": email, "password": "Test@1234", "phone": "9222222222"
    }, timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    return {"token": d["token"], "user": d["user"], "email": email}


# ---------- OTP (mock) ----------
class TestOTP:
    def test_otp_request_returns_dev_otp(self):
        phone = f"98{uuid.uuid4().int % 100000000:08d}"
        r = requests.post(f"{API}/auth/otp/request", json={"phone": phone}, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "sent"
        assert "otp_dev" in d and len(d["otp_dev"]) == 6
        assert d["expires_in"] == 600

    def test_otp_request_invalid_phone(self):
        r = requests.post(f"{API}/auth/otp/request", json={"phone": "123"}, timeout=10)
        assert r.status_code == 400

    def test_otp_verify_creates_user_and_returns_jwt(self):
        phone = f"97{uuid.uuid4().int % 100000000:08d}"
        req = requests.post(f"{API}/auth/otp/request", json={"phone": phone}, timeout=10).json()
        otp = req["otp_dev"]
        v = requests.post(f"{API}/auth/otp/verify",
                          json={"phone": phone, "otp": otp, "name": "OTP User"},
                          timeout=10)
        assert v.status_code == 200, v.text
        d = v.json()
        assert "token" in d and len(d["token"]) > 20
        assert d["user"]["phone"] == phone
        assert d["user"]["role"] == "user"

        # verify /auth/me works
        me = requests.get(f"{API}/auth/me", headers=_auth(d["token"]), timeout=10)
        assert me.status_code == 200
        assert me.json()["phone"] == phone

    def test_otp_verify_bad_code(self):
        phone = f"96{uuid.uuid4().int % 100000000:08d}"
        requests.post(f"{API}/auth/otp/request", json={"phone": phone}, timeout=10)
        r = requests.post(f"{API}/auth/otp/verify",
                          json={"phone": phone, "otp": "000000"}, timeout=10)
        assert r.status_code == 400


# ---------- Packages / Knowledge / Testimonials ----------
class TestStaticContent:
    def test_packages(self):
        r = requests.get(f"{API}/packages", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 3
        for p in data:
            for k in ("id", "name", "price", "original_price", "services"):
                assert k in p, f"missing {k}"

    def test_testimonials(self):
        r = requests.get(f"{API}/testimonials", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert len(data) >= 3
        assert all("name" in t and "rating" in t for t in data)

    def test_knowledge_list(self):
        r = requests.get(f"{API}/knowledge", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert len(data) >= 3
        # list endpoint excludes body
        assert all("body" not in a for a in data)

    def test_knowledge_detail(self):
        listing = requests.get(f"{API}/knowledge", timeout=10).json()
        aid = listing[0]["id"]
        r = requests.get(f"{API}/knowledge/{aid}", timeout=10)
        assert r.status_code == 200
        assert "body" in r.json() and len(r.json()["body"]) > 20

    def test_knowledge_detail_404(self):
        r = requests.get(f"{API}/knowledge/does-not-exist", timeout=10)
        assert r.status_code == 404


# ---------- Consultations ----------
class TestConsultations:
    consultation_id = None

    def test_create_no_auth(self):
        r = requests.post(f"{API}/consultations", json={
            "name": "TEST Lead", "phone": "9999999999",
            "email": "lead@example.com", "service_interest": "GST",
            "message": "Need help"
        }, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["status"] == "received"
        assert "id" in d
        TestConsultations.consultation_id = d["id"]

    def test_admin_list(self, admin_token):
        r = requests.get(f"{API}/admin/consultations", headers=_auth(admin_token), timeout=10)
        assert r.status_code == 200
        items = r.json()
        assert any(i["id"] == TestConsultations.consultation_id for i in items)

    def test_admin_patch_status(self, admin_token):
        cid = TestConsultations.consultation_id
        r = requests.patch(f"{API}/admin/consultations/{cid}",
                           headers=_auth(admin_token),
                           json={"status": "contacted"}, timeout=10)
        assert r.status_code == 200
        # verify persisted
        items = requests.get(f"{API}/admin/consultations", headers=_auth(admin_token), timeout=10).json()
        match = next(i for i in items if i["id"] == cid)
        assert match["status"] == "contacted"

    def test_admin_endpoints_require_admin(self, regular_user):
        r = requests.get(f"{API}/admin/consultations", headers=_auth(regular_user["token"]), timeout=10)
        assert r.status_code == 403


# ---------- Experts ----------
class TestExperts:
    expert_id = None

    def test_admin_create_expert_no_bson(self, admin_token):
        r = requests.post(f"{API}/admin/experts", headers=_auth(admin_token), json={
            "name": "TEST CA Neha", "role": "CA", "specialization": "GST & ITR",
            "email": "neha@example.com", "phone": "9000000099", "bio": "10 yrs"
        }, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "_id" not in d, "MongoDB _id must not leak"
        assert d["id"] and d["name"] == "TEST CA Neha"
        assert d["available"] is True
        TestExperts.expert_id = d["id"]

    def test_public_list_shows_available(self):
        r = requests.get(f"{API}/experts", timeout=10)
        assert r.status_code == 200
        ids = {e["id"] for e in r.json()}
        assert TestExperts.expert_id in ids

    def test_admin_list(self, admin_token):
        r = requests.get(f"{API}/admin/experts", headers=_auth(admin_token), timeout=10)
        assert r.status_code == 200
        assert any(e["id"] == TestExperts.expert_id for e in r.json())

    def test_admin_delete(self, admin_token):
        eid = TestExperts.expert_id
        r = requests.delete(f"{API}/admin/experts/{eid}", headers=_auth(admin_token), timeout=10)
        assert r.status_code == 200
        # verify gone from public list
        pub = requests.get(f"{API}/experts", timeout=10).json()
        assert all(e["id"] != eid for e in pub)


# ---------- Order Assign ----------
class TestOrderAssign:
    def test_assign_expert_sets_name_on_order(self, admin_token, regular_user):
        # create an expert
        e = requests.post(f"{API}/admin/experts", headers=_auth(admin_token), json={
            "name": "TEST Assign Expert", "role": "Lawyer", "specialization": "Corporate"
        }, timeout=10).json()
        eid = e["id"]

        # create an order for regular_user
        o = requests.post(f"{API}/orders", headers=_auth(regular_user["token"]), json={
            "service_id": "msme", "documents": [], "apply_credits": False
        }, timeout=10).json()
        oid = o["id"]

        r = requests.patch(f"{API}/admin/orders/{oid}/assign",
                           headers=_auth(admin_token),
                           json={"expert_id": eid}, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["assigned_expert_id"] == eid
        assert d["assigned_expert_name"] == "TEST Assign Expert"
        assert d["assigned_expert_role"] == "Lawyer"

        # cleanup
        requests.delete(f"{API}/admin/experts/{eid}", headers=_auth(admin_token), timeout=10)


# ---------- Admin Services CRUD ----------
class TestAdminServicesCRUD:
    slug = None

    def test_create_service(self, admin_token):
        slug = f"test-svc-{uuid.uuid4().hex[:6]}"
        TestAdminServicesCRUD.slug = slug
        body = {
            "slug": slug, "category": "TEST", "name": "TEST Service",
            "short_desc": "test desc", "description": "full desc",
            "price": 999, "original_price": 1999, "timeline": "1 day",
            "inclusions": ["a", "b"], "documents_required": ["PAN"],
            "faqs": [], "icon": "FileText", "featured": False, "popular": False,
        }
        r = requests.post(f"{API}/admin/services", headers=_auth(admin_token), json=body, timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["slug"] == slug
        assert "_id" not in d

        # verify public GET
        g = requests.get(f"{API}/services/{slug}", timeout=10)
        assert g.status_code == 200

    def test_duplicate_slug_rejected(self, admin_token):
        body = {
            "slug": TestAdminServicesCRUD.slug, "category": "X", "name": "X",
            "short_desc": "", "description": "", "price": 1, "original_price": 1,
            "timeline": "x", "inclusions": [], "documents_required": [],
        }
        r = requests.post(f"{API}/admin/services", headers=_auth(admin_token), json=body, timeout=10)
        assert r.status_code == 400

    def test_patch_service(self, admin_token):
        r = requests.patch(f"{API}/admin/services/{TestAdminServicesCRUD.slug}",
                           headers=_auth(admin_token),
                           json={"price": 1234, "name": "TEST Service Updated"}, timeout=10)
        assert r.status_code == 200
        d = r.json()
        assert d["price"] == 1234
        assert d["name"] == "TEST Service Updated"

    def test_delete_service(self, admin_token):
        r = requests.delete(f"{API}/admin/services/{TestAdminServicesCRUD.slug}",
                            headers=_auth(admin_token), timeout=10)
        assert r.status_code == 200
        g = requests.get(f"{API}/services/{TestAdminServicesCRUD.slug}", timeout=10)
        assert g.status_code == 404

    def test_services_require_admin(self, regular_user):
        r = requests.post(f"{API}/admin/services", headers=_auth(regular_user["token"]), json={
            "slug": "x", "category": "x", "name": "x", "short_desc": "x", "description": "x",
            "price": 1, "original_price": 1, "timeline": "x",
            "inclusions": [], "documents_required": []
        }, timeout=10)
        assert r.status_code == 403


# ---------- Chat ----------
class TestChat:
    order_id = None

    @pytest.fixture(autouse=True, scope="class")
    def _make_order(self, request, regular_user):
        o = requests.post(f"{API}/orders", headers=_auth(regular_user["token"]), json={
            "service_id": "msme", "documents": []
        }, timeout=10).json()
        TestChat.order_id = o["id"]
        yield

    def test_owner_can_post_and_get(self, regular_user):
        r = requests.post(f"{API}/orders/{TestChat.order_id}/messages",
                          headers=_auth(regular_user["token"]),
                          json={"text": "Hello from owner"}, timeout=10)
        assert r.status_code == 200
        m = r.json()
        assert m["text"] == "Hello from owner"
        assert m["sender_role"] == "user"

        g = requests.get(f"{API}/orders/{TestChat.order_id}/messages",
                         headers=_auth(regular_user["token"]), timeout=10)
        assert g.status_code == 200
        assert any(x["text"] == "Hello from owner" for x in g.json())

    def test_admin_can_chat(self, admin_token):
        r = requests.post(f"{API}/orders/{TestChat.order_id}/messages",
                          headers=_auth(admin_token),
                          json={"text": "Admin reply"}, timeout=10)
        assert r.status_code == 200
        assert r.json()["sender_role"] == "admin"

    def test_other_user_forbidden(self, other_user):
        r = requests.get(f"{API}/orders/{TestChat.order_id}/messages",
                         headers=_auth(other_user["token"]), timeout=10)
        assert r.status_code == 403
        p = requests.post(f"{API}/orders/{TestChat.order_id}/messages",
                          headers=_auth(other_user["token"]),
                          json={"text": "nope"}, timeout=10)
        assert p.status_code == 403


# ---------- Invoice ----------
class TestInvoice:
    def test_invoice_400_if_pending(self, regular_user):
        o = requests.post(f"{API}/orders", headers=_auth(regular_user["token"]), json={
            "service_id": "msme", "documents": []
        }, timeout=10).json()
        r = requests.get(f"{API}/orders/{o['id']}/invoice",
                         headers=_auth(regular_user["token"]), timeout=10)
        assert r.status_code == 400

    def test_invoice_after_payment(self, regular_user):
        o = requests.post(f"{API}/orders", headers=_auth(regular_user["token"]), json={
            "service_id": "msme", "documents": []
        }, timeout=10).json()
        oid = o["id"]
        v = requests.post(f"{API}/payments/verify",
                         headers=_auth(regular_user["token"]),
                         json={"order_id": oid, "razorpay_payment_id": "pay_inv",
                               "razorpay_signature": "mock_sig_inv"}, timeout=10)
        assert v.status_code == 200
        r = requests.get(f"{API}/orders/{oid}/invoice",
                         headers=_auth(regular_user["token"]), timeout=10)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("invoice_no", "order_id", "company", "customer", "items",
                  "subtotal", "cgst", "sgst", "total"):
            assert k in d, f"missing {k}"
        assert d["total"] == o["amount"]
        assert d["invoice_no"].startswith("INV-")

    def test_invoice_other_user_forbidden(self, regular_user, other_user):
        o = requests.post(f"{API}/orders", headers=_auth(regular_user["token"]), json={
            "service_id": "msme", "documents": []
        }, timeout=10).json()
        requests.post(f"{API}/payments/verify",
                      headers=_auth(regular_user["token"]),
                      json={"order_id": o["id"], "razorpay_payment_id": "p",
                            "razorpay_signature": "mock_sig_x"}, timeout=10)
        r = requests.get(f"{API}/orders/{o['id']}/invoice",
                         headers=_auth(other_user["token"]), timeout=10)
        assert r.status_code == 403


# ---------- Admin Analytics ----------
class TestAnalytics:
    def test_analytics_shape(self, admin_token):
        r = requests.get(f"{API}/admin/analytics", headers=_auth(admin_token), timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "revenue_7d" in d and len(d["revenue_7d"]) == 7
        for day in d["revenue_7d"]:
            assert "date" in day and "revenue" in day
        assert "top_services" in d and isinstance(d["top_services"], list)
        assert "by_category" in d and isinstance(d["by_category"], list)
        assert "leads_total" in d and isinstance(d["leads_total"], int)

    def test_analytics_requires_admin(self, regular_user):
        r = requests.get(f"{API}/admin/analytics", headers=_auth(regular_user["token"]), timeout=10)
        assert r.status_code == 403
