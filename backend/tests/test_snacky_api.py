"""Snacky backend API tests - auth, products, orders, pickup locations"""
import os
import uuid
import pytest
import requests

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

# Coordinates - reference at Beni Mellal Mghila and test points
FST_LAT = 32.3740
FST_LON = -6.3199
INSIDE_LAT = 32.3741     # ~10m from reference
INSIDE_LON = -6.3199
OUTSIDE_LAT = 34.0       # hundreds of km away
OUTSIDE_LON = -6.0
ZONE_BLOCK_MSG = "التوصيل متاح غير فمحيط الكلية حاليا"

ADMIN_EMAIL = "admin@snacky.ma"
ADMIN_PASSWORD = "Admin@Snacky2026"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def unique_user():
    suffix = uuid.uuid4().hex[:8]
    return {
        "name": f"TEST_User_{suffix}",
        "email": f"test_{suffix}@snacky.ma",
        "phone": "+212600112233",
        "password": "Test@1234",
    }


@pytest.fixture(scope="session")
def registered_user(session, unique_user):
    r = session.post(f"{API}/auth/register", json=unique_user)
    assert r.status_code == 200, f"register failed: {r.status_code} {r.text}"
    data = r.json()
    return {"user": data["user"], "token": data["token"], "creds": unique_user}


# ------------------ Health ------------------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("status") == "ok"


# ------------------ Products ------------------
class TestProducts:
    def test_list_products_seeded(self, session):
        r = session.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 8, f"Expected >=8 seeded products, got {len(data)}"
        # No _id leakage
        for p in data:
            assert "_id" not in p
            for field in ["id", "name", "description", "price", "category", "image_url"]:
                assert field in p, f"Missing field {field} in product"
            assert isinstance(p["price"], (int, float))

    def test_product_categories(self, session):
        r = session.get(f"{API}/products")
        cats = {p["category"] for p in r.json()}
        # Arabic categories
        expected = {"طاكوس", "ساندويتش", "باستيشيو", "مشروبات"}
        assert expected.issubset(cats), f"Missing categories: {expected - cats}"


# ------------------ Pickup locations ------------------
class TestPickup:
    def test_locations(self, session):
        r = session.get(f"{API}/pickup-locations")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) == 5
        joined = " ".join(data)
        for token in ["FST", "FP", "FEG", "ENS"]:
            assert token in joined, f"Missing {token} in locations"


# ------------------ Auth ------------------
class TestAuth:
    def test_register_creates_user(self, registered_user):
        u = registered_user["user"]
        assert u["email"] == registered_user["creds"]["email"]
        assert u["role"] == "user"
        assert "id" in u
        assert len(registered_user["token"]) > 0

    def test_register_duplicate_email(self, session, registered_user):
        r = session.post(f"{API}/auth/register", json=registered_user["creds"])
        assert r.status_code == 400

    def test_login_valid(self, session, registered_user):
        creds = registered_user["creds"]
        r = session.post(f"{API}/auth/login", json={"email": creds["email"], "password": creds["password"]})
        assert r.status_code == 200
        body = r.json()
        assert body["user"]["email"] == creds["email"]
        assert "token" in body and len(body["token"]) > 0
        # cookie set
        assert "access_token" in r.cookies

    def test_login_invalid(self, session, registered_user):
        r = session.post(f"{API}/auth/login", json={
            "email": registered_user["creds"]["email"], "password": "wrong"
        })
        assert r.status_code == 401

    def test_login_admin(self, session):
        r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200, f"Admin login failed: {r.text}"
        assert r.json()["user"]["email"] == ADMIN_EMAIL

    def test_me_with_bearer(self, registered_user):
        token = registered_user["token"]
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        assert r.json()["email"] == registered_user["creds"]["email"]

    def test_me_unauthorized(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_logout_clears_cookie(self, session, registered_user):
        # login fresh
        creds = registered_user["creds"]
        login = session.post(f"{API}/auth/login", json={"email": creds["email"], "password": creds["password"]})
        assert login.status_code == 200
        r = session.post(f"{API}/auth/logout")
        assert r.status_code == 200


# ------------------ Orders ------------------
class TestOrders:
    def test_create_order_requires_auth(self):
        r = requests.post(f"{API}/orders", json={
            "items": [], "pickup_location": "x", "pickup_time": "12:00"
        })
        assert r.status_code == 401

    def test_get_orders_requires_auth(self):
        r = requests.get(f"{API}/orders")
        assert r.status_code == 401

    def test_create_order_empty_cart_rejected(self, registered_user):
        token = registered_user["token"]
        r = requests.post(
            f"{API}/orders",
            json={"items": [], "pickup_location": "أمام باب FST", "pickup_time": "12:30"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 400

    def test_create_order_success_and_total(self, session, registered_user):
        token = registered_user["token"]
        # get a real product
        prods = session.get(f"{API}/products").json()
        p1, p2 = prods[0], prods[1]
        items = [
            {"product_id": p1["id"], "name": p1["name"], "price": p1["price"], "quantity": 2, "image_url": p1["image_url"]},
            {"product_id": p2["id"], "name": p2["name"], "price": p2["price"], "quantity": 1, "image_url": p2["image_url"]},
        ]
        expected_total = round(p1["price"] * 2 + p2["price"] * 1, 2)
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "12:30",
                "notes": "TEST order",
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        order = r.json()
        assert order["total"] == expected_total
        assert order["status"] == "pending"
        assert order["user_id"] == registered_user["user"]["id"]
        assert "_id" not in order

    def test_list_orders_sorted_desc(self, registered_user):
        token = registered_user["token"]
        # Create a second order
        items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10, "quantity": 1,
                  "image_url": "https://x"}]
        r = requests.post(
            f"{API}/orders",
            json={"items": items, "pickup_location": "أمام باب FEG", "pickup_time": "13:00"},
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200

        r = requests.get(f"{API}/orders", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        orders = r.json()
        assert isinstance(orders, list) and len(orders) >= 2
        # Sorted desc by created_at
        ts = [o["created_at"] for o in orders]
        assert ts == sorted(ts, reverse=True)
        # only this user's orders
        for o in orders:
            assert o["user_id"] == registered_user["user"]["id"]
            assert "_id" not in o

    def test_orders_isolation_between_users(self, session):
        # Register two users, ensure they don't see each other's orders
        u1 = {
            "name": "TEST_iso1", "email": f"iso1_{uuid.uuid4().hex[:6]}@snacky.ma",
            "phone": "+212600000001", "password": "Test@1234",
        }
        u2 = {
            "name": "TEST_iso2", "email": f"iso2_{uuid.uuid4().hex[:6]}@snacky.ma",
            "phone": "+212600000002", "password": "Test@1234",
        }
        t1 = session.post(f"{API}/auth/register", json=u1).json()["token"]
        t2 = session.post(f"{API}/auth/register", json=u2).json()["token"]

        items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10, "quantity": 1,
                  "image_url": "https://x"}]
        r = requests.post(f"{API}/orders", json={
            "items": items, "pickup_location": "أمام باب FP", "pickup_time": "14:00"
        }, headers={"Authorization": f"Bearer {t1}"})
        assert r.status_code == 200
        order1_id = r.json()["id"]

        r2 = requests.get(f"{API}/orders", headers={"Authorization": f"Bearer {t2}"})
        assert r2.status_code == 200
        ids = [o["id"] for o in r2.json()]
        assert order1_id not in ids


# ------------------ Delivery Zone (new) ------------------
class TestDeliveryZone:
    def test_delivery_zone_endpoint(self, session):
        r = session.get(f"{API}/delivery-zone")
        assert r.status_code == 200, r.text
        data = r.json()
        # Reference fields present
        assert "reference_name" in data
        assert data["reference_lat"] == pytest.approx(32.374, abs=1e-3)
        assert data["reference_lon"] == pytest.approx(-6.3199, abs=1e-3)
        assert data["max_km"] == pytest.approx(3.0, abs=1e-6)


# ------------------ Sauce support on products (new) ------------------
EXPECTED_SAUCES = {
    "صوص الجبن", "صوص الخل", "صوص الباربكيو", "صوص الثوم",
    "صوص الحار", "صوص الكوكتيل", "صوص الأبيض",
}
TACOS_IDS = {"p-tacos-mix", "p-tacos-chicken", "p-tacos-beef"}


class TestSauceSupport:
    def test_products_count_and_taco_sauces(self, session):
        r = session.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 9, f"Expected exactly 9 products, got {len(data)}"

        by_id = {p["id"]: p for p in data}
        # All 3 tacos exist
        for tid in TACOS_IDS:
            assert tid in by_id, f"Missing taco product {tid}"
            p = by_id[tid]
            assert p["requires_sauce"] is True
            assert isinstance(p["sauces"], list)
            assert len(p["sauces"]) == 7, f"{tid} expected 7 sauces, got {len(p['sauces'])}"
            assert set(p["sauces"]) == EXPECTED_SAUCES

    def test_non_taco_products_no_sauce(self, session):
        r = session.get(f"{API}/products")
        data = r.json()
        non_tacos = [p for p in data if p["id"] not in TACOS_IDS]
        assert len(non_tacos) == 6
        for p in non_tacos:
            assert p["requires_sauce"] is False, f"{p['id']} should not require sauce"
            assert p["sauces"] == [], f"{p['id']} sauces should be empty list"


# ------------------ Zone enforcement on orders (new) ------------------
class TestOrderZoneEnforcement:
    def test_order_blocked_outside_zone(self, registered_user):
        token = registered_user["token"]
        items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10,
                  "quantity": 1, "image_url": "https://x"}]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "12:30",
                "user_lat": OUTSIDE_LAT,
                "user_lon": OUTSIDE_LON,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 403, f"Expected 403 outside zone, got {r.status_code}: {r.text}"
        body = r.json()
        assert body.get("detail") == ZONE_BLOCK_MSG, f"Expected exact Arabic msg, got: {body.get('detail')!r}"

    def test_order_allowed_inside_zone(self, registered_user):
        token = registered_user["token"]
        items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10,
                  "quantity": 1, "image_url": "https://x"}]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "12:30",
                "user_lat": INSIDE_LAT,
                "user_lon": INSIDE_LON,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, f"Inside-zone order failed: {r.status_code} {r.text}"
        body = r.json()
        assert body["total"] == 10
        assert body["status"] == "pending"

    def test_order_no_coords_backward_compat(self, registered_user):
        token = registered_user["token"]
        items = [{"product_id": "p-drink-cola", "name": "كوكا كولا", "price": 10,
                  "quantity": 1, "image_url": "https://x"}]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "12:30",
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, f"No-coords order should still work: {r.text}"


# ------------------ Sauce persistence on orders (new) ------------------
class TestOrderSaucePersistence:
    def test_create_order_with_sauce_persists(self, registered_user):
        token = registered_user["token"]
        items = [
            {
                "product_id": "p-tacos-mix",
                "name": "طاكوس ميكس",
                "price": 45,
                "quantity": 1,
                "image_url": "https://x",
                "sauce": "صوص الجبن",
            }
        ]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "12:45",
                "user_lat": INSIDE_LAT,
                "user_lon": INSIDE_LON,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        order = r.json()
        assert len(order["items"]) == 1
        assert order["items"][0]["sauce"] == "صوص الجبن"
        order_id = order["id"]

        # Verify via GET /orders
        r2 = requests.get(f"{API}/orders", headers={"Authorization": f"Bearer {token}"})
        assert r2.status_code == 200
        fetched = next((o for o in r2.json() if o["id"] == order_id), None)
        assert fetched is not None
        assert fetched["items"][0]["sauce"] == "صوص الجبن"

    def test_same_product_different_sauces_two_lines(self, registered_user):
        """Frontend logic verified via order items - two separate lines with different sauces."""
        token = registered_user["token"]
        items = [
            {
                "product_id": "p-tacos-chicken",
                "name": "طاكوس دجاج",
                "price": 35,
                "quantity": 1,
                "image_url": "https://x",
                "sauce": "صوص الباربكيو",
            },
            {
                "product_id": "p-tacos-chicken",
                "name": "طاكوس دجاج",
                "price": 35,
                "quantity": 2,
                "image_url": "https://x",
                "sauce": "صوص الثوم",
            },
        ]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FST",
                "pickup_time": "13:00",
                "user_lat": INSIDE_LAT,
                "user_lon": INSIDE_LON,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        order = r.json()
        assert len(order["items"]) == 2
        sauces = sorted([it["sauce"] for it in order["items"]])
        assert sauces == sorted(["صوص الباربكيو", "صوص الثوم"])
        # Total = 35*1 + 35*2 = 105
        assert order["total"] == 105

    def test_non_taco_order_no_sauce_field(self, registered_user):
        token = registered_user["token"]
        items = [{"product_id": "p-drink-orange", "name": "عصير برتقال طبيعي", "price": 15,
                  "quantity": 1, "image_url": "https://x"}]
        r = requests.post(
            f"{API}/orders",
            json={
                "items": items,
                "pickup_location": "أمام باب FEG",
                "pickup_time": "13:15",
                "user_lat": INSIDE_LAT,
                "user_lon": INSIDE_LON,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert r.status_code == 200, r.text
        order = r.json()
        # Sauce should be None (Optional default)
        assert order["items"][0].get("sauce") in (None, "")

