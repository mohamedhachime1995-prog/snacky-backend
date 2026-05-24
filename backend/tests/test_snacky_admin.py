"""Snacky admin endpoints tests - products CRUD, orders list/status, stats, auth/role checks"""
import os
import uuid
import pytest
import requests

# Load BASE_URL from frontend/.env to match user-facing endpoint
_DEFAULT_BACKEND = "http://localhost:8000"
try:
    with open("/app/frontend/.env") as _f:
        for _line in _f:
            if _line.startswith("REACT_APP_BACKEND_URL="):
                _DEFAULT_BACKEND = _line.split("=", 1)[1].strip()
                break
except Exception:
    pass
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", _DEFAULT_BACKEND).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@snacky.ma"
ADMIN_PASSWORD = "Admin@Snacky2026"
ADMIN_ONLY_MSG = "مخصص للمشرف فقط"
INVALID_STATUS_MSG = "حالة غير صالحة"
VALID_STATUSES = ["pending", "confirmed", "ready", "completed", "cancelled"]

INSIDE_LAT = 33.0030
INSIDE_LON = -7.6160


# ---------------- Fixtures ----------------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    body = r.json()
    assert body["user"].get("role") == "admin", f"admin role missing: {body['user']}"
    return body["token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def user_token():
    creds = {
        "name": "TEST_AdminGuard",
        "email": f"test_admin_guard_{uuid.uuid4().hex[:8]}@snacky.ma",
        "phone": "+212600999111",
        "password": "Test@1234",
    }
    r = requests.post(f"{API}/auth/register", json=creds)
    assert r.status_code == 200, r.text
    return r.json()["token"], creds


@pytest.fixture(scope="module")
def user_headers(user_token):
    token, _ = user_token
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def created_product_ids():
    """Track product IDs created during tests for cleanup."""
    ids = []
    yield ids
    # Best-effort cleanup using admin token
    try:
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        if r.status_code == 200:
            tok = r.json()["token"]
            for pid in ids:
                requests.delete(f"{API}/admin/products/{pid}",
                                headers={"Authorization": f"Bearer {tok}"})
    except Exception:
        pass


# ---------------- Auth / Role Guards ----------------
class TestAdminAuthGuards:
    def test_unauth_stats_401(self):
        r = requests.get(f"{API}/admin/stats")
        assert r.status_code == 401, r.text

    def test_unauth_orders_401(self):
        r = requests.get(f"{API}/admin/orders")
        assert r.status_code == 401, r.text

    def test_unauth_create_product_401(self):
        r = requests.post(f"{API}/admin/products", json={
            "name": "x", "price": 1, "category": "x", "image_url": "https://x"
        })
        assert r.status_code == 401, r.text

    def test_unauth_update_product_401(self):
        r = requests.put(f"{API}/admin/products/p-doesnotexist", json={"name": "y"})
        assert r.status_code == 401, r.text

    def test_unauth_delete_product_401(self):
        r = requests.delete(f"{API}/admin/products/p-doesnotexist")
        assert r.status_code == 401, r.text

    def test_unauth_patch_order_status_401(self):
        r = requests.patch(f"{API}/admin/orders/o-x/status", json={"status": "ready"})
        assert r.status_code == 401, r.text

    def test_non_admin_stats_403(self, user_headers):
        r = requests.get(f"{API}/admin/stats", headers=user_headers)
        assert r.status_code == 403, r.text
        assert r.json().get("detail") == ADMIN_ONLY_MSG

    def test_non_admin_orders_403(self, user_headers):
        r = requests.get(f"{API}/admin/orders", headers=user_headers)
        assert r.status_code == 403
        assert r.json().get("detail") == ADMIN_ONLY_MSG

    def test_non_admin_create_product_403(self, user_headers):
        r = requests.post(f"{API}/admin/products", json={
            "name": "x", "price": 1.0, "category": "x", "image_url": "https://x"
        }, headers=user_headers)
        assert r.status_code == 403
        assert r.json().get("detail") == ADMIN_ONLY_MSG

    def test_non_admin_update_product_403(self, user_headers):
        r = requests.put(f"{API}/admin/products/p-x", json={"name": "y"}, headers=user_headers)
        assert r.status_code == 403

    def test_non_admin_delete_product_403(self, user_headers):
        r = requests.delete(f"{API}/admin/products/p-x", headers=user_headers)
        assert r.status_code == 403

    def test_non_admin_patch_status_403(self, user_headers):
        r = requests.patch(f"{API}/admin/orders/o-x/status", json={"status": "ready"},
                           headers=user_headers)
        assert r.status_code == 403


# ---------------- Stats ----------------
class TestAdminStats:
    def test_stats_shape_and_values(self, admin_headers):
        r = requests.get(f"{API}/admin/stats", headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        for key in ["total_orders", "pending", "ready", "completed",
                    "total_products", "total_users", "revenue"]:
            assert key in data, f"missing key {key} in stats"
        # types
        for key in ["total_orders", "pending", "ready", "completed",
                    "total_products", "total_users"]:
            assert isinstance(data[key], int), f"{key} should be int, got {type(data[key])}"
        assert isinstance(data["revenue"], (int, float))
        # products seeded
        assert data["total_products"] >= 9
        assert data["total_orders"] >= 0
        assert data["revenue"] >= 0


# ---------------- Product CRUD ----------------
class TestAdminProductsCRUD:
    def _payload(self, suffix):
        return {
            "name": f"TEST_Product_{suffix}",
            "description": "Test description",
            "price": 12.5,
            "category": "طاكوس",
            "image_url": "https://images.unsplash.com/photo-1551504734-5ee1c4a1479b",
            "requires_sauce": True,
            "sauces": ["صوص الجبن", "صوص الحار"],
        }

    def test_create_product_success(self, admin_headers, created_product_ids):
        payload = self._payload(uuid.uuid4().hex[:6])
        r = requests.post(f"{API}/admin/products", json=payload, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["id"].startswith("p-"), f"id should start with p- got {data['id']}"
        # 10 hex chars after p-
        assert len(data["id"]) == len("p-") + 10
        assert data["name"] == payload["name"]
        assert data["price"] == payload["price"]
        assert data["category"] == payload["category"]
        assert data["requires_sauce"] is True
        assert data["sauces"] == payload["sauces"]
        assert "_id" not in data
        created_product_ids.append(data["id"])

        # Verify persistence via public listing
        r2 = requests.get(f"{API}/products")
        ids = [p["id"] for p in r2.json()]
        assert data["id"] in ids

    def test_update_product_partial(self, admin_headers, created_product_ids):
        # Create then partial update
        payload = self._payload(uuid.uuid4().hex[:6])
        r = requests.post(f"{API}/admin/products", json=payload, headers=admin_headers)
        assert r.status_code == 200
        pid = r.json()["id"]
        created_product_ids.append(pid)

        upd = {"price": 99.99, "name": "TEST_Updated_Name"}
        r2 = requests.put(f"{API}/admin/products/{pid}", json=upd, headers=admin_headers)
        assert r2.status_code == 200, r2.text
        data = r2.json()
        assert data["price"] == 99.99
        assert data["name"] == "TEST_Updated_Name"
        # Unchanged fields preserved
        assert data["category"] == payload["category"]
        assert data["description"] == payload["description"]
        assert data["sauces"] == payload["sauces"]

        # Verify in public listing
        r3 = requests.get(f"{API}/products")
        match = next((p for p in r3.json() if p["id"] == pid), None)
        assert match is not None
        assert match["price"] == 99.99
        assert match["name"] == "TEST_Updated_Name"

    def test_update_nonexisting_404(self, admin_headers):
        r = requests.put(f"{API}/admin/products/p-doesnotexist123",
                         json={"name": "z"}, headers=admin_headers)
        assert r.status_code == 404, r.text

    def test_delete_product_success(self, admin_headers):
        payload = self._payload(uuid.uuid4().hex[:6])
        r = requests.post(f"{API}/admin/products", json=payload, headers=admin_headers)
        assert r.status_code == 200
        pid = r.json()["id"]

        r2 = requests.delete(f"{API}/admin/products/{pid}", headers=admin_headers)
        assert r2.status_code == 200, r2.text
        body = r2.json()
        assert "message" in body
        assert body.get("id") == pid

        # Verify product is gone from public listing
        r3 = requests.get(f"{API}/products")
        ids = [p["id"] for p in r3.json()]
        assert pid not in ids

    def test_delete_nonexisting_404(self, admin_headers):
        r = requests.delete(f"{API}/admin/products/p-deadbeef00", headers=admin_headers)
        assert r.status_code == 404


# ---------------- Admin Orders ----------------
@pytest.fixture(scope="module")
def user_order(user_token):
    token, _ = user_token
    items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10,
              "quantity": 1, "image_url": "https://x"}]
    # No coords -> bypass delivery zone enforcement for test stability
    r = requests.post(f"{API}/orders", json={
        "items": items,
        "pickup_location": "أمام باب FST",
        "pickup_time": "12:30",
        "notes": "TEST admin order",
    }, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    return r.json()


class TestAdminOrders:
    def test_list_returns_all_orders_with_enrichment(self, admin_headers, user_order, user_token):
        r = requests.get(f"{API}/admin/orders", headers=admin_headers)
        assert r.status_code == 200, r.text
        orders = r.json()
        assert isinstance(orders, list)
        assert len(orders) >= 1
        # find the order we created
        match = next((o for o in orders if o["id"] == user_order["id"]), None)
        assert match is not None, "Admin should see user's order"
        # Enrichment fields present (may be None for orphaned orders but our test user exists)
        assert "user_name" in match
        assert "user_email" in match
        assert "user_phone" in match
        _, creds = user_token
        assert match["user_email"] == creds["email"]
        assert match["user_name"] == creds["name"]
        assert match["user_phone"] == creds["phone"]
        # No _id leak
        for o in orders:
            assert "_id" not in o

    def test_patch_status_success_each_valid(self, admin_headers, user_order):
        order_id = user_order["id"]
        for status in VALID_STATUSES:
            r = requests.patch(f"{API}/admin/orders/{order_id}/status",
                               json={"status": status}, headers=admin_headers)
            assert r.status_code == 200, f"status {status} failed: {r.text}"
            assert r.json()["status"] == status

        # Verify final status persisted via admin GET
        r2 = requests.get(f"{API}/admin/orders", headers=admin_headers)
        match = next(o for o in r2.json() if o["id"] == order_id)
        assert match["status"] == VALID_STATUSES[-1]

    def test_patch_invalid_status_400(self, admin_headers, user_order):
        r = requests.patch(f"{API}/admin/orders/{user_order['id']}/status",
                           json={"status": "INVALID_X"}, headers=admin_headers)
        assert r.status_code == 400, r.text
        assert r.json().get("detail") == INVALID_STATUS_MSG

    def test_patch_nonexisting_order_404(self, admin_headers):
        fake = f"order-{uuid.uuid4().hex}"
        r = requests.patch(f"{API}/admin/orders/{fake}/status",
                           json={"status": "ready"}, headers=admin_headers)
        assert r.status_code == 404, r.text


# ---------------- Privilege Escalation Guard ----------------
class TestUserOrderIsolation:
    def test_regular_user_only_sees_own_orders(self, user_token, admin_headers):
        """Regular user GET /api/orders must not return other users' orders even when admin has many."""
        token, creds = user_token
        # Get all orders via admin
        all_r = requests.get(f"{API}/admin/orders", headers=admin_headers)
        assert all_r.status_code == 200
        all_orders = all_r.json()

        # Get this user's orders
        r = requests.get(f"{API}/orders", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        user_orders = r.json()

        # Find this user's id from one of their orders
        # (admin enrichment has user_email so we filter)
        user_email = creds["email"]
        own_in_admin = [o for o in all_orders if o.get("user_email") == user_email]
        # All my orders should be a subset of own_in_admin
        own_ids = {o["id"] for o in own_in_admin}
        user_ids = {o["id"] for o in user_orders}
        assert user_ids.issubset(own_ids), "User saw orders not belonging to them"

        # And user should NOT see orders belonging to OTHER users
        other_admin_orders = [o for o in all_orders if o.get("user_email") != user_email]
        other_ids = {o["id"] for o in other_admin_orders}
        assert user_ids.isdisjoint(other_ids), "Privilege escalation: user sees other users' orders"
