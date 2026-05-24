from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends, Response, UploadFile, File
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import bcrypt
import jwt
import requests
import asyncio
import resend
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
from datetime import datetime, timezone, timedelta


# ---------- DB ----------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# ---------- App ----------
app = FastAPI(title="Snacky API")
api_router = APIRouter(prefix="/api")

# ---------- JWT ----------
JWT_ALGORITHM = "HS256"

def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "access",
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


# ---------- Models ----------
class RegisterRequest(BaseModel):
    name: str
    email: EmailStr
    phone: str
    password: str

class LoginRequest(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    role: str = "user"

class AuthResponse(BaseModel):
    user: UserOut
    token: str

class Product(BaseModel):
    id: str
    name: str
    description: str
    price: float
    category: str
    image_url: str
    requires_sauce: bool = False
    sauces: List[str] = []
    display_order: int = 0
    is_available: bool = True

class CartItem(BaseModel):
    product_id: str
    name: str
    price: float
    quantity: int
    image_url: str
    sauce: Optional[str] = None

class OrderCreate(BaseModel):
    items: List[CartItem]
    pickup_location: str
    pickup_time: str
    notes: Optional[str] = ""
    user_lat: Optional[float] = None
    user_lon: Optional[float] = None

class OrderOut(BaseModel):
    id: str
    user_id: str
    items: List[CartItem]
    total: float
    pickup_location: str
    pickup_time: str
    notes: str = ""
    status: str = "pending"
    created_at: str
    daily_number: Optional[int] = None


# ---------- Auth dep ----------
async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="غير مسجل الدخول")
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="رمز غير صالح")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="المستخدم غير موجود")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="انتهت صلاحية الجلسة")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="رمز غير صالح")


async def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="مخصص للمشرف فقط")
    return current_user


# ---------- Admin Models ----------
class ProductCreate(BaseModel):
    name: str
    description: str = ""
    price: float
    category: str
    image_url: str
    requires_sauce: bool = False
    sauces: List[str] = []
    is_available: bool = True

class ProductUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    requires_sauce: Optional[bool] = None
    sauces: Optional[List[str]] = None
    is_available: Optional[bool] = None

class OrderStatusUpdate(BaseModel):
    status: str  # pending | confirmed | ready | completed | cancelled

class DeliveryAgentCreate(BaseModel):
    name: str
    phone: str

class DeliveryOtpRequest(BaseModel):
    phone: str

class DeliveryOtpVerify(BaseModel):
    phone: str
    code: str

class DeliverConfirm(BaseModel):
    paid_amount: Optional[float] = None

class DeliveryFail(BaseModel):
    reason: Optional[str] = ""

class DeliveryHeartbeat(BaseModel):
    lat: Optional[float] = None
    lon: Optional[float] = None

class AgentActiveUpdate(BaseModel):
    is_active: bool


class AgentCommissionUpdate(BaseModel):
    commission_rate: float  # percent, 0..100


class DeliveryRegisterRequest(BaseModel):
    code: str
    name: str
    phone: str


def normalize_phone(phone: str) -> str:
    """Strip whitespace/separators, keep + and digits."""
    if not phone:
        return ""
    s = phone.strip().replace(" ", "").replace("-", "")
    # Ensure leading + or digit
    return s


async def require_delivery(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "delivery":
        raise HTTPException(status_code=403, detail="مخصص للمندوبين فقط")
    if current_user.get("is_active") is False:
        raise HTTPException(status_code=403, detail="حسابك معطّل، تواصل مع الإدارة")
    return current_user


# ---------- Auth Endpoints ----------
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(payload: RegisterRequest, response: Response):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل من قبل")

    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "name": payload.name.strip(),
        "email": email,
        "phone": payload.phone.strip(),
        "password_hash": hash_password(payload.password),
        "role": "user",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)

    token = create_access_token(user_id, email)
    response.set_cookie(
        key="access_token", value=token, httponly=True, secure=False,
        samesite="lax", max_age=7 * 24 * 3600, path="/"
    )
    return AuthResponse(
        user=UserOut(id=user_id, name=user_doc["name"], email=email, phone=user_doc["phone"], role="user"),
        token=token,
    )


@api_router.post("/auth/login", response_model=AuthResponse)
async def login(payload: LoginRequest, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")

    token = create_access_token(user["id"], email)
    response.set_cookie(
        key="access_token", value=token, httponly=True, secure=False,
        samesite="lax", max_age=7 * 24 * 3600, path="/"
    )
    return AuthResponse(
        user=UserOut(id=user["id"], name=user["name"], email=email, phone=user["phone"], role=user.get("role", "user")),
        token=token,
    )


@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"message": "تم تسجيل الخروج"}


@api_router.get("/auth/me", response_model=UserOut)
async def me(current_user: dict = Depends(get_current_user)):
    return UserOut(
        id=current_user["id"],
        name=current_user["name"],
        email=current_user["email"],
        phone=current_user["phone"],
        role=current_user.get("role", "user"),
    )


# ---------- Password Reset ----------
class ForgotPasswordRequest(BaseModel):
    email: EmailStr

class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


def _send_reset_email_sync(to_email: str, name: str, reset_url: str) -> dict:
    resend.api_key = os.environ["RESEND_API_KEY"]
    sender = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
    html = f"""
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head><meta charset="UTF-8"></head>
    <body style="margin:0;padding:0;background:#FFF8F1;font-family:Arial,Tahoma,sans-serif;direction:rtl;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#FFF8F1;padding:30px 0;">
        <tr><td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 8px 24px rgba(249,115,22,0.08);">
            <tr>
              <td align="center" style="background:linear-gradient(135deg,#F97316,#EF4444);padding:32px 24px;">
                <div style="display:inline-block;background:#fff;width:56px;height:56px;border-radius:16px;line-height:56px;font-size:28px;">🍔</div>
                <h1 style="color:#fff;margin:14px 0 0;font-size:26px;font-weight:900;">Snacky</h1>
                <p style="color:rgba(255,255,255,0.92);margin:4px 0 0;font-size:13px;">طاكوس، ساندويتش، باستيشيو</p>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 28px;color:#1a1a1a;text-align:right;">
                <h2 style="margin:0 0 12px;font-size:22px;font-weight:800;">مرحباً {name} 👋</h2>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#444;">
                  وصلنا طلب لإعادة تعيين كلمة المرور ديال حسابك في Snacky.
                </p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#444;">
                  كليكي على الزر تحت باش تخلق كلمة مرور جديدة:
                </p>
                <table cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 24px;">
                  <tr><td align="center" style="background:#F97316;border-radius:999px;">
                    <a href="{reset_url}" style="display:inline-block;padding:14px 36px;color:#fff;text-decoration:none;font-weight:800;font-size:16px;font-family:Arial,sans-serif;">
                      إعادة تعيين كلمة المرور
                    </a>
                  </td></tr>
                </table>
                <div style="background:#FFF8F1;border-right:4px solid #F97316;padding:12px 16px;border-radius:8px;margin-bottom:20px;">
                  <p style="margin:0;font-size:13px;color:#666;line-height:1.6;">
                    ⏰ هذا الرابط صالح <strong>15 دقيقة</strong> فقط<br/>
                    🔒 إلا ما طلبتي هاد التغيير، تجاهل هذا الإيميل
                  </p>
                </div>
                <p style="margin:0;font-size:12px;color:#888;line-height:1.6;direction:ltr;text-align:left;word-break:break-all;">
                  Or copy this link:<br/>
                  <a href="{reset_url}" style="color:#F97316;">{reset_url}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="background:#FAFAFA;padding:20px;border-top:1px solid #FFE7D3;">
                <p style="margin:0;font-size:12px;color:#999;">© Snacky · صنع بحب 🧡 في المغرب</p>
              </td>
            </tr>
          </table>
        </td></tr>
      </table>
    </body></html>
    """
    return resend.Emails.send({
        "from": f"Snacky <{sender}>",
        "to": [to_email],
        "subject": "🔑 إعادة تعيين كلمة المرور - Snacky",
        "html": html,
    })


@api_router.post("/auth/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})

    # Always return success to avoid email enumeration
    generic_response = {
        "message": "إذا كان الإيميل مسجل عندنا، غادي يصلك رابط إعادة تعيين كلمة المرور",
    }
    if not user:
        return generic_response

    # Invalidate previous tokens for this user
    await db.password_resets.update_many(
        {"user_id": user["id"], "used": False},
        {"$set": {"used": True, "invalidated_at": datetime.now(timezone.utc).isoformat()}},
    )

    token = uuid.uuid4().hex + uuid.uuid4().hex
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    await db.password_resets.insert_one({
        "token": token,
        "user_id": user["id"],
        "email": email,
        "expires_at": expires_at.isoformat(),
        "used": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })

    frontend_url = os.environ.get("FRONTEND_URL", "").rstrip("/")
    if not frontend_url:
        # Fallback to backend host if FRONTEND_URL missing
        frontend_url = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
    reset_url = f"{frontend_url}/reset-password?token={token}"

    try:
        await asyncio.to_thread(
            _send_reset_email_sync,
            email,
            user.get("name", "زبون عزيز"),
            reset_url,
        )
        logging.info(f"Password reset email sent to {email}")
    except Exception as e:
        logging.error(f"Failed to send reset email: {e}")
        # Don't expose internal errors; still return generic success
    return generic_response


@api_router.post("/auth/reset-password", response_model=AuthResponse)
async def reset_password(payload: ResetPasswordRequest, response: Response):
    if not payload.new_password or len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="كلمة المرور يجب أن تكون 6 أحرف على الأقل")

    record = await db.password_resets.find_one({"token": payload.token, "used": False})
    if not record:
        raise HTTPException(status_code=400, detail="الرابط غير صالح أو تم استعماله من قبل")

    try:
        expires = datetime.fromisoformat(record["expires_at"])
    except Exception:
        raise HTTPException(status_code=400, detail="رابط غير صالح")
    if datetime.now(timezone.utc) > expires:
        raise HTTPException(status_code=400, detail="انتهت صلاحية الرابط، اطلب رابط جديد")

    user = await db.users.find_one({"id": record["user_id"]})
    if not user:
        raise HTTPException(status_code=400, detail="المستخدم غير موجود")

    # Update password
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )
    # Mark token as used
    await db.password_resets.update_one(
        {"token": payload.token},
        {"$set": {"used": True, "used_at": datetime.now(timezone.utc).isoformat()}},
    )

    # Auto-login
    token = create_access_token(user["id"], user["email"])
    response.set_cookie(
        key="access_token", value=token, httponly=True, secure=False,
        samesite="lax", max_age=7 * 24 * 3600, path="/",
    )
    return AuthResponse(
        user=UserOut(
            id=user["id"],
            name=user["name"],
            email=user["email"],
            phone=user["phone"],
            role=user.get("role", "user"),
        ),
        token=token,
    )


# ---------- Products ----------
@api_router.get("/products", response_model=List[Product])
async def list_products():
    products = await db.products.find({}, {"_id": 0}).sort([
        ("category", 1),
        ("display_order", 1),
        ("name", 1),
    ]).to_list(1000)
    # Defaults for legacy docs
    for p in products:
        p.setdefault("display_order", 0)
        p.setdefault("is_available", True)
    return products


# ---------- Delivery Zone ----------
import math

def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


@api_router.get("/delivery-zone")
async def delivery_zone():
    return {
        "reference_name": os.environ.get(
            "REFERENCE_NAME",
            "جامعة السلطان مولاي سليمان - بني ملال مغيلة",
        ),
        "reference_lat": float(os.environ.get("FST_LAT", "32.3740")),
        "reference_lon": float(os.environ.get("FST_LON", "-6.3199")),
        "max_km": float(os.environ.get("MAX_DELIVERY_KM", "3")),
    }


# ---------- Orders ----------
DAILY_ORDER_START = 100


async def _next_daily_order_number() -> int:
    """Return the next sequential order number for today (Africa/Casablanca).
    Resets to DAILY_ORDER_START (100) at 00:00 local time each day.
    Atomic via MongoDB upsert + $inc to avoid race conditions.
    """
    from zoneinfo import ZoneInfo
    from pymongo import ReturnDocument
    today_key = datetime.now(ZoneInfo("Africa/Casablanca")).strftime("%Y-%m-%d")
    doc = await db.daily_order_counters.find_one_and_update(
        {"_id": today_key},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    return DAILY_ORDER_START + (doc["seq"] - 1)


@api_router.post("/orders", response_model=OrderOut)
async def create_order(
    payload: OrderCreate,
    current_user: dict = Depends(get_current_user),
):
    if not payload.items:
        raise HTTPException(status_code=400, detail="السلة فارغة")

    # Server-side availability enforcement
    product_ids = list({i.product_id for i in payload.items})
    products = await db.products.find(
        {"id": {"$in": product_ids}},
        {"_id": 0, "id": 1, "name": 1, "is_available": 1},
    ).to_list(1000)
    prod_map = {p["id"]: p for p in products}
    unavailable_names = []
    for it in payload.items:
        p = prod_map.get(it.product_id)
        if not p:
            unavailable_names.append(it.name)
        elif p.get("is_available", True) is False:
            unavailable_names.append(p.get("name") or it.name)
    if unavailable_names:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "OUT_OF_STOCK",
                "message": "بعض المنتوجات نفذت من المخزون. المرجو مراجعة السلة",
                "items": list(dict.fromkeys(unavailable_names)),
            },
        )

    # Server-side delivery zone enforcement
    if payload.user_lat is not None and payload.user_lon is not None:
        ref_lat = float(os.environ.get("FST_LAT", "32.3740"))
        ref_lon = float(os.environ.get("FST_LON", "-6.3199"))
        max_km = float(os.environ.get("MAX_DELIVERY_KM", "3"))
        dist = haversine_km(ref_lat, ref_lon, payload.user_lat, payload.user_lon)
        if dist > max_km:
            raise HTTPException(
                status_code=403,
                detail="التوصيل متاح غير فمحيط الكلية حاليا",
            )

    total = sum(item.price * item.quantity for item in payload.items)
    order_id = str(uuid.uuid4())
    created_at = datetime.now(timezone.utc).isoformat()
    daily_number = await _next_daily_order_number()
    doc = {
        "id": order_id,
        "user_id": current_user["id"],
        "items": [item.model_dump() for item in payload.items],
        "total": round(total, 2),
        "pickup_location": payload.pickup_location,
        "pickup_time": payload.pickup_time,
        "notes": payload.notes or "",
        "status": "pending",
        "created_at": created_at,
        "daily_number": daily_number,
    }
    await db.orders.insert_one(doc)
    doc.pop("_id", None)
    return OrderOut(**doc)


@api_router.get("/orders", response_model=List[OrderOut])
async def list_user_orders(current_user: dict = Depends(get_current_user)):
    orders = await db.orders.find(
        {"user_id": current_user["id"]}, {"_id": 0}
    ).sort("created_at", -1).to_list(1000)
    return orders


# ---------- Pickup Locations ----------
@api_router.get("/pickup-locations", response_model=List[str])
async def pickup_locations():
    return [
        "أمام باب FST",
        "أمام باب FP",
        "أمام باب الحي الجامعي الرئيسي",
        "أمام باب FEG",
        "أمام باب ENS",
    ]


@api_router.get("/")
async def root():
    return {"message": "Snacky API is running", "status": "ok"}


# ---------- Local file storage ----------
APP_NAME = "snacky"
UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_SIZE = 5 * 1024 * 1024  # 5 MB


def _storage_path(path: str) -> Path:
    candidate = Path(path)
    if candidate.is_absolute():
        raise HTTPException(status_code=400, detail="مسار غير صالح")
    return UPLOAD_DIR / candidate


def put_object(path: str, data: bytes, content_type: str) -> dict:
    target = _storage_path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return {"path": path, "size": len(data), "content_type": content_type}


def get_object(path: str) -> tuple:
    target = _storage_path(path)
    if not target.exists():
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    return target.read_bytes(), "application/octet-stream"


@api_router.post("/admin/upload-image")
async def admin_upload_image(
    file: UploadFile = File(...),
    admin: dict = Depends(require_admin),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="نوع الملف غير مدعوم. استخدم JPG، PNG، WEBP أو GIF",
        )
    data = await file.read()
    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="حجم الصورة يتجاوز 5 ميجابايت")
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="ملف فارغ")

    ext = (file.filename.rsplit(".", 1)[-1].lower()
           if file.filename and "." in file.filename else "jpg")
    if ext == "jpeg":
        ext = "jpg"
    path = f"{APP_NAME}/products/{uuid.uuid4().hex}.{ext}"
    result = put_object(path, data, file.content_type)

    # Save reference in DB
    file_doc = {
        "id": str(uuid.uuid4()),
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": admin["id"],
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "is_deleted": False,
    }
    await db.files.insert_one(file_doc)

    # Public URL through backend
    backend_url = os.environ.get("REACT_APP_BACKEND_URL", "")
    public_url = f"/api/files/{result['path']}"
    return {
        "url": public_url,
        "path": result["path"],
        "size": file_doc["size"],
        "content_type": file.content_type,
    }


@api_router.get("/files/{path:path}")
async def serve_file(path: str):
    """Public file serving - returns the image bytes for use in <img src>."""
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(status_code=404, detail="الملف غير موجود")
    data, content_type = get_object(path)
    return Response(
        content=data,
        media_type=record.get("content_type", content_type),
        headers={"Cache-Control": "public, max-age=86400"},
    )


@api_router.get("/admin/files")
async def admin_list_files(admin: dict = Depends(require_admin)):
    """List all uploaded files (most recent first) for reuse in product dialog."""
    files = await db.files.find(
        {"is_deleted": False, "content_type": {"$regex": "^image/"}},
        {"_id": 0, "id": 1, "storage_path": 1, "content_type": 1, "original_filename": 1, "uploaded_at": 1, "size": 1}
    ).sort("uploaded_at", -1).to_list(200)
    backend_url = os.environ.get("REACT_APP_BACKEND_URL", "")
    return [
        {
            **f,
            "url": f"/api/files/{f['storage_path']}",
        }
        for f in files
    ]


# ---------- App Settings (logo, app name, etc.) ----------
@api_router.get("/settings/app")
async def get_public_app_settings():
    """Public app settings (logo URL, app name) consumed by Navbar/headers."""
    doc = await db.settings.find_one({"key": "app_settings"}, {"_id": 0}) or {}
    return {
        "logo_url": doc.get("logo_url") or None,
        "app_name": doc.get("app_name") or "Snacky",
    }


@api_router.post("/admin/settings/app-logo")
async def admin_upload_app_logo(
    file: UploadFile = File(...),
    admin: dict = Depends(require_admin),
):
    """Upload a new app logo. Stores in object storage + saves URL in settings."""
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="نوع الملف غير مدعوم. استخدم JPG، PNG، WEBP أو GIF",
        )
    data = await file.read()
    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="حجم الصورة يتجاوز 5 ميجابايت")
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="ملف فارغ")

    ext = (file.filename.rsplit(".", 1)[-1].lower()
           if file.filename and "." in file.filename else "png")
    if ext == "jpeg":
        ext = "jpg"
    path = f"{APP_NAME}/branding/logo-{uuid.uuid4().hex}.{ext}"
    result = put_object(path, data, file.content_type)

    # Save reference in files collection
    await db.files.insert_one({
        "id": str(uuid.uuid4()),
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": admin["id"],
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "is_deleted": False,
        "kind": "app_logo",
    })

    public_url = f"/api/files/{result['path']}"
    await db.settings.update_one(
        {"key": "app_settings"},
        {"$set": {
            "logo_url": public_url,
            "logo_updated_at": datetime.now(timezone.utc).isoformat(),
            "logo_updated_by": admin["id"],
        }},
        upsert=True,
    )
    return {"logo_url": public_url}


@api_router.delete("/admin/settings/app-logo")
async def admin_reset_app_logo(admin: dict = Depends(require_admin)):
    await db.settings.update_one(
        {"key": "app_settings"},
        {"$set": {"logo_url": None}},
        upsert=True,
    )
    return {"logo_url": None}


# ---------- Admin Endpoints ----------
VALID_STATUSES = {"pending", "confirmed", "ready", "completed", "cancelled"}


@api_router.post("/admin/products", response_model=Product)
async def admin_create_product(payload: ProductCreate, admin: dict = Depends(require_admin)):
    product_id = f"p-{uuid.uuid4().hex[:10]}"
    # Place at the end of its category by default
    last = await db.products.find_one(
        {"category": payload.category},
        sort=[("display_order", -1)],
        projection={"display_order": 1},
    )
    next_order = (last.get("display_order", 0) + 1) if last else 0
    doc = {
        "id": product_id,
        "name": payload.name.strip(),
        "description": payload.description or "",
        "price": float(payload.price),
        "category": payload.category,
        "image_url": payload.image_url,
        "requires_sauce": bool(payload.requires_sauce),
        "sauces": payload.sauces or [],
        "display_order": next_order,
        "is_available": bool(payload.is_available),
    }
    await db.products.insert_one(dict(doc))
    return Product(**doc)


class ReorderRequest(BaseModel):
    ids: List[str]


@api_router.put("/admin/products/reorder")
async def admin_reorder_products(payload: ReorderRequest, admin: dict = Depends(require_admin)):
    """Assigns display_order 0..N-1 based on the order of ids provided.
    The ids do not need to belong to the same category — each receives its position.
    """
    if not payload.ids:
        raise HTTPException(status_code=400, detail="لائحة فارغة")
    for idx, pid in enumerate(payload.ids):
        await db.products.update_one({"id": pid}, {"$set": {"display_order": idx}})
    return {"ok": True, "count": len(payload.ids)}


@api_router.put("/admin/products/{product_id}", response_model=Product)
async def admin_update_product(
    product_id: str,
    payload: ProductUpdate,
    admin: dict = Depends(require_admin),
):
    update = {k: v for k, v in payload.model_dump(exclude_none=True).items()}
    if not update:
        raise HTTPException(status_code=400, detail="لا توجد تغييرات")
    result = await db.products.update_one({"id": product_id}, {"$set": update})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="المنتج غير موجود")
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return Product(**doc)


@api_router.delete("/admin/products/{product_id}")
async def admin_delete_product(product_id: str, admin: dict = Depends(require_admin)):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="المنتج غير موجود")
    return {"message": "تم حذف المنتج", "id": product_id}


class AvailabilityUpdate(BaseModel):
    is_available: bool


@api_router.patch("/admin/products/{product_id}/availability")
async def admin_set_product_availability(
    product_id: str,
    payload: AvailabilityUpdate,
    admin: dict = Depends(require_admin),
):
    result = await db.products.update_one(
        {"id": product_id},
        {"$set": {"is_available": bool(payload.is_available)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="المنتج غير موجود")
    return {"ok": True, "is_available": payload.is_available}


# ---------- Category Ordering ----------
@api_router.get("/categories")
async def list_categories():
    """Returns categories in admin-defined order (or alphabetical fallback)."""
    settings = await db.settings.find_one({"key": "app_settings"}, {"_id": 0}) or {}
    order = settings.get("category_order") or []
    # Discover actual categories in use
    actual = await db.products.distinct("category")
    # Keep ordered ones that still exist, then append new ones at the end
    seen = set()
    result = []
    for c in order:
        if c in actual and c not in seen:
            result.append(c)
            seen.add(c)
    for c in sorted(actual):
        if c not in seen:
            result.append(c)
            seen.add(c)
    return result


class CategoryOrderUpdate(BaseModel):
    order: List[str]


@api_router.put("/admin/categories/order")
async def admin_set_category_order(
    payload: CategoryOrderUpdate,
    admin: dict = Depends(require_admin),
):
    await db.settings.update_one(
        {"key": "app_settings"},
        {"$set": {"category_order": payload.order}},
        upsert=True,
    )
    return {"ok": True, "order": payload.order}


class ArchiveRequest(BaseModel):
    label: Optional[str] = None


async def _perform_archive(label_override: Optional[str] = None, admin_doc: Optional[dict] = None):
    """Shared archive routine used by both manual button and scheduler.
    Returns the result dict, or None if there were no orders to archive.
    """
    current_orders = await db.orders.find({}, {"_id": 0}).to_list(10000)
    if not current_orders:
        return None

    snapshot_id = str(uuid.uuid4())
    archived_at = datetime.now(timezone.utc).isoformat()
    # Use Morocco local date so the label reads as "today" from Casablanca
    try:
        from zoneinfo import ZoneInfo
        local_now = datetime.now(ZoneInfo("Africa/Casablanca"))
    except Exception:
        local_now = datetime.now(timezone.utc)
    label = label_override or local_now.strftime("%Y-%m-%d")

    user_ids = list({o.get("user_id") for o in current_orders if o.get("user_id")})
    agent_ids = list({o.get("assigned_to") for o in current_orders if o.get("assigned_to")})
    users = await db.users.find(
        {"id": {"$in": user_ids}},
        {"_id": 0, "id": 1, "name": 1, "phone": 1, "email": 1},
    ).to_list(2000) if user_ids else []
    agents = await db.users.find(
        {"id": {"$in": agent_ids}},
        {"_id": 0, "id": 1, "name": 1, "phone": 1},
    ).to_list(500) if agent_ids else []
    user_map = {u["id"]: u for u in users}
    agent_map = {a["id"]: a for a in agents}

    total_revenue = 0.0
    completed_revenue = 0.0
    by_status = {}
    by_category = {}
    by_agent = {}
    top_items = {}
    for o in current_orders:
        total = float(o.get("total") or 0)
        total_revenue += total
        s = o.get("status", "pending")
        by_status[s] = by_status.get(s, 0) + 1
        if s == "completed":
            completed_revenue += total
        a_id = o.get("assigned_to")
        if a_id and o.get("delivery_status") == "delivered":
            adoc = agent_map.get(a_id, {})
            key = adoc.get("name") or a_id
            entry = by_agent.setdefault(key, {"count": 0, "cash": 0.0, "phone": adoc.get("phone")})
            entry["count"] += 1
            entry["cash"] += float(o.get("paid_amount") or total or 0)
        for it in o.get("items", []) or []:
            name = it.get("name", "—")
            qty = int(it.get("quantity") or 1)
            top_items[name] = top_items.get(name, 0) + qty
            cat = it.get("category")
            if cat:
                by_category[cat] = by_category.get(cat, 0) + qty

    top_items_sorted = sorted(top_items.items(), key=lambda x: -x[1])[:10]
    top_agent = max(by_agent.items(), key=lambda x: x[1]["count"]) if by_agent else None

    stats = {
        "order_count": len(current_orders),
        "total_revenue": round(total_revenue, 2),
        "completed_revenue": round(completed_revenue, 2),
        "by_status": by_status,
        "by_category": by_category,
        "top_items": [{"name": n, "qty": q} for n, q in top_items_sorted],
        "top_agent": (
            {"name": top_agent[0], "phone": top_agent[1].get("phone"),
             "count": top_agent[1]["count"], "cash": round(top_agent[1]["cash"], 2)}
            if top_agent else None
        ),
        "agents": [
            {"name": k, "phone": v.get("phone"), "count": v["count"], "cash": round(v["cash"], 2)}
            for k, v in by_agent.items()
        ],
    }

    snapshot_doc = {
        "id": snapshot_id,
        "label": label,
        "archived_at": archived_at,
        "archived_by": admin_doc["id"] if admin_doc else "system",
        "archived_by_name": admin_doc.get("name") if admin_doc else "أرشفة تلقائية",
        "auto": admin_doc is None,
        "stats": stats,
    }
    await db.archive_snapshots.insert_one(dict(snapshot_doc))

    archived_docs = []
    for o in current_orders:
        u = user_map.get(o.get("user_id"), {})
        a = agent_map.get(o.get("assigned_to"))
        archived_docs.append({
            **o,
            "archive_id": snapshot_id,
            "archive_label": label,
            "archived_at": archived_at,
            "user_name": u.get("name"),
            "user_phone": u.get("phone"),
            "agent_name": a["name"] if a else None,
            "agent_phone": a["phone"] if a else None,
        })
    if archived_docs:
        await db.archived_orders.insert_many(archived_docs)

    # Build a dedicated `delivery_archive` collection (per-agent history of delivered orders)
    delivery_archive_docs = []
    for o in current_orders:
        if o.get("delivery_status") != "delivered":
            continue
        if not o.get("assigned_to"):
            continue
        a = agent_map.get(o.get("assigned_to"), {})
        u = user_map.get(o.get("user_id"), {})
        items_summary = ", ".join(
            f"{it.get('name','—')} × {it.get('quantity', 1)}" for it in (o.get("items") or [])[:5]
        )
        delivery_archive_docs.append({
            "id": str(uuid.uuid4()),
            "order_id": o["id"],
            "archive_id": snapshot_id,
            "archive_label": label,
            "delivery_agent_id": o["assigned_to"],
            "delivery_agent_name": a.get("name"),
            "delivery_agent_phone": a.get("phone"),
            "customer_name": u.get("name"),
            "customer_phone": u.get("phone"),
            "pickup_location": o.get("pickup_location"),
            "total": float(o.get("total") or 0),
            "paid_amount": float(o.get("paid_amount") or o.get("total") or 0),
            "items_summary": items_summary,
            "items_count": sum(int(it.get("quantity", 1)) for it in (o.get("items") or [])),
            "accepted_at": o.get("accepted_at"),
            "delivered_at": o.get("delivered_at"),
            "created_at": o.get("created_at"),
            "archived_at": archived_at,
        })
    if delivery_archive_docs:
        await db.delivery_archive.insert_many(delivery_archive_docs)

    # Mark the original orders as "archived" before removing them from the active list.
    # This is harmless because the data has already been copied to archived_orders +
    # delivery_archive, but keeps semantics clear in any downstream tool that reads
    # the archived_orders collection.
    for d in archived_docs:
        d["status"] = "archived"
    # Note: the active orders collection is cleared below — only the snapshots remain.

    await db.orders.delete_many({})

    return {
        "ok": True,
        "snapshot_id": snapshot_id,
        "label": label,
        "stats": stats,
        "archived_count": len(current_orders),
    }


@api_router.post("/admin/orders/archive")
async def admin_archive_orders(payload: Optional[ArchiveRequest] = None, admin: dict = Depends(require_admin)):
    result = await _perform_archive(
        label_override=payload.label if payload else None,
        admin_doc=admin,
    )
    if result is None:
        raise HTTPException(status_code=400, detail="ما كاينش طلبات للأرشفة")
    return result


@api_router.get("/admin/archive")
async def admin_list_archive(admin: dict = Depends(require_admin)):
    snapshots = await db.archive_snapshots.find(
        {}, {"_id": 0},
    ).sort("archived_at", -1).to_list(500)
    return snapshots


@api_router.get("/admin/archive/{snapshot_id}")
async def admin_get_archive(snapshot_id: str, admin: dict = Depends(require_admin)):
    snapshot = await db.archive_snapshots.find_one({"id": snapshot_id}, {"_id": 0})
    if not snapshot:
        raise HTTPException(status_code=404, detail="الأرشيف غير موجود")
    orders = await db.archived_orders.find(
        {"archive_id": snapshot_id}, {"_id": 0},
    ).sort("created_at", -1).to_list(10000)
    return {"snapshot": snapshot, "orders": orders}


@api_router.delete("/admin/archive/{snapshot_id}")
async def admin_delete_archive(snapshot_id: str, admin: dict = Depends(require_admin)):
    snap = await db.archive_snapshots.find_one({"id": snapshot_id})
    if not snap:
        raise HTTPException(status_code=404, detail="الأرشيف غير موجود")
    await db.archived_orders.delete_many({"archive_id": snapshot_id})
    await db.archive_snapshots.delete_one({"id": snapshot_id})
    return {"ok": True}


class AdminOrderOut(OrderOut):
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    user_phone: Optional[str] = None
    printed_at: Optional[str] = None


@api_router.get("/admin/orders", response_model=List[AdminOrderOut])
async def admin_list_orders(admin: dict = Depends(require_admin)):
    orders = await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    # Enrich with user info
    user_ids = list({o["user_id"] for o in orders})
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "name": 1, "email": 1, "phone": 1}
    ).to_list(1000)
    user_map = {u["id"]: u for u in users}
    enriched = []
    for o in orders:
        u = user_map.get(o["user_id"], {})
        enriched.append({
            **o,
            "user_name": u.get("name"),
            "user_email": u.get("email"),
            "user_phone": u.get("phone"),
        })
    return enriched


@api_router.get("/admin/orders/{order_id}", response_model=AdminOrderOut)
async def admin_get_order(order_id: str, admin: dict = Depends(require_admin)):
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    # Mark as printed if accessed (this endpoint is used by the print page).
    # Also auto-promote pending orders to "ready" so the delivery agent sees them immediately.
    if not o.get("printed_at"):
        printed_at = datetime.now(timezone.utc).isoformat()
        update = {"printed_at": printed_at, "printed_by": admin["id"]}
        if o.get("status") in (None, "pending", "confirmed"):
            update["status"] = "ready"
            o["status"] = "ready"
        await db.orders.update_one(
            {"id": order_id},
            {"$set": update},
        )
        o["printed_at"] = printed_at
    u = await db.users.find_one(
        {"id": o["user_id"]}, {"_id": 0, "name": 1, "email": 1, "phone": 1}
    ) or {}
    return AdminOrderOut(
        **o,
        user_name=u.get("name"),
        user_email=u.get("email"),
        user_phone=u.get("phone"),
    )


# ---------- Admin: Delivery Agents Management ----------
@api_router.get("/admin/delivery-agents")
async def admin_list_delivery_agents(admin: dict = Depends(require_admin)):
    agents = await db.users.find(
        {"role": "delivery"},
        {"_id": 0, "id": 1, "name": 1, "phone": 1, "created_at": 1, "is_active": 1},
    ).to_list(200)
    # Attach active OTP (if any, not yet used)
    for a in agents:
        otp = await db.delivery_otps.find_one(
            {"phone": a["phone"], "used": False},
            sort=[("created_at", -1)],
        )
        a["active_otp"] = otp.get("code") if otp else None
        a["otp_expires_at"] = otp.get("expires_at") if otp else None
    return agents


@api_router.post("/admin/delivery-agents")
async def admin_create_delivery_agent(payload: DeliveryAgentCreate, admin: dict = Depends(require_admin)):
    phone = normalize_phone(payload.phone)
    if not phone or len(phone) < 7:
        raise HTTPException(status_code=400, detail="رقم الهاتف غير صالح")
    existing = await db.users.find_one({"phone": phone})
    if existing:
        raise HTTPException(status_code=400, detail="هاد الرقم مسجل من قبل")
    user_id = str(uuid.uuid4())
    # Synthetic unique email so we don't break the email unique index
    synth_email = f"delivery+{user_id[:8]}@snacky.local"
    await db.users.insert_one({
        "id": user_id,
        "name": payload.name.strip(),
        "email": synth_email,
        "phone": phone,
        "password_hash": "",
        "role": "delivery",
        "is_active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"id": user_id, "name": payload.name, "phone": phone, "role": "delivery"}


@api_router.delete("/admin/delivery-agents/{agent_id}")
async def admin_delete_delivery_agent(agent_id: str, admin: dict = Depends(require_admin)):
    result = await db.users.delete_one({"id": agent_id, "role": "delivery"})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="المندوب غير موجود")
    await db.delivery_otps.delete_many({"phone": {"$exists": True}})  # cleanup unused
    return {"message": "تم حذف المندوب"}


# ---------- Delivery Auth (OTP) ----------
import secrets

# ---------- Delivery Invite Link ----------
@api_router.get("/admin/delivery/invite-code")
async def admin_get_delivery_invite_code(admin: dict = Depends(require_admin)):
    """Return the current delivery invite code, creating one on first call."""
    doc = await db.settings.find_one({"key": "delivery_invite_code"}, {"_id": 0})
    if not doc or not doc.get("code"):
        code = secrets.token_urlsafe(9).replace("-", "x").replace("_", "y")[:12]
        await db.settings.update_one(
            {"key": "delivery_invite_code"},
            {"$set": {
                "code": code,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "created_by": admin["id"],
            }},
            upsert=True,
        )
        return {"code": code}
    return {"code": doc["code"]}


@api_router.post("/admin/delivery/invite-code/regenerate")
async def admin_regenerate_delivery_invite_code(admin: dict = Depends(require_admin)):
    code = secrets.token_urlsafe(9).replace("-", "x").replace("_", "y")[:12]
    await db.settings.update_one(
        {"key": "delivery_invite_code"},
        {"$set": {
            "code": code,
            "regenerated_at": datetime.now(timezone.utc).isoformat(),
            "regenerated_by": admin["id"],
        }},
        upsert=True,
    )
    return {"code": code}


@api_router.post("/delivery/register", response_model=AuthResponse)
async def delivery_register(payload: DeliveryRegisterRequest, response: Response):
    """Public self-registration via invite code. Creates the agent and signs them in."""
    code = (payload.code or "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="رابط التسجيل غير صالح")
    doc = await db.settings.find_one({"key": "delivery_invite_code"}, {"_id": 0})
    if not doc or doc.get("code") != code:
        raise HTTPException(status_code=400, detail="رابط التسجيل غير صالح أو منتهي الصلاحية")

    name = (payload.name or "").strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="الاسم قصير جداً")
    phone = normalize_phone(payload.phone)
    if not phone or len(phone) < 7:
        raise HTTPException(status_code=400, detail="رقم الهاتف غير صالح")

    # If a user with this phone already exists, allow login only if they are a delivery agent
    existing = await db.users.find_one({"phone": phone})
    if existing:
        if existing.get("role") != "delivery":
            raise HTTPException(status_code=400, detail="هاد الرقم مسجل من قبل بحساب آخر")
        user = existing
    else:
        user_id = str(uuid.uuid4())
        synth_email = f"delivery+{user_id[:8]}@snacky.local"
        user = {
            "id": user_id,
            "name": name,
            "email": synth_email,
            "phone": phone,
            "password_hash": "",
            "role": "delivery",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "registered_via": "invite_link",
        }
        await db.users.insert_one(user)

    token = create_access_token(user["id"], user.get("email", phone))
    response.set_cookie(
        key="access_token", value=token, httponly=True, secure=False,
        samesite="lax", max_age=7 * 24 * 3600, path="/",
    )
    return AuthResponse(
        user=UserOut(
            id=user["id"], name=user["name"], email=user.get("email", ""),
            phone=user["phone"], role="delivery",
        ),
        token=token,
    )


@api_router.post("/delivery/request-otp")
async def delivery_request_otp(payload: DeliveryOtpRequest):
    phone = normalize_phone(payload.phone)
    user = await db.users.find_one({"phone": phone, "role": "delivery"})
    if not user:
        # Generic message to avoid enumeration
        return {"message": "إذا الرقم مسجل، غادي يصلك الكود قريباً"}
    # Invalidate old codes
    await db.delivery_otps.update_many(
        {"phone": phone, "used": False},
        {"$set": {"used": True, "invalidated_at": datetime.now(timezone.utc).isoformat()}},
    )
    code = f"{secrets.randbelow(1000000):06d}"
    await db.delivery_otps.insert_one({
        "phone": phone,
        "code": code,
        "user_id": user["id"],
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat(),
        "used": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    logging.info(f"Generated delivery OTP for {phone}: {code}")
    return {"message": "تم إنشاء الكود. المدير غادي يصيفطو ليك عبر واتساب"}


@api_router.post("/delivery/verify-otp", response_model=AuthResponse)
async def delivery_verify_otp(payload: DeliveryOtpVerify, response: Response):
    phone = normalize_phone(payload.phone)
    code = (payload.code or "").strip()
    otp = await db.delivery_otps.find_one({"phone": phone, "code": code, "used": False})
    if not otp:
        raise HTTPException(status_code=400, detail="الكود غير صحيح")
    try:
        if datetime.now(timezone.utc) > datetime.fromisoformat(otp["expires_at"]):
            raise HTTPException(status_code=400, detail="انتهت صلاحية الكود")
    except (KeyError, ValueError):
        raise HTTPException(status_code=400, detail="كود غير صالح")
    user = await db.users.find_one({"id": otp["user_id"], "role": "delivery"})
    if not user:
        raise HTTPException(status_code=400, detail="المندوب غير موجود")
    await db.delivery_otps.update_one(
        {"_id": otp["_id"]},
        {"$set": {"used": True, "used_at": datetime.now(timezone.utc).isoformat()}},
    )
    token = create_access_token(user["id"], user.get("email", phone))
    response.set_cookie(
        key="access_token", value=token, httponly=True, secure=False,
        samesite="lax", max_age=7 * 24 * 3600, path="/",
    )
    return AuthResponse(
        user=UserOut(
            id=user["id"], name=user["name"], email=user.get("email", ""),
            phone=user["phone"], role="delivery",
        ),
        token=token,
    )


# ---------- Delivery Order Endpoints ----------
@api_router.get("/delivery/available-orders")
async def delivery_available_orders(agent: dict = Depends(require_delivery)):
    """Orders available for pickup: printed by admin + not yet assigned + still open."""
    orders = await db.orders.find(
        {
            "printed_at": {"$exists": True, "$ne": None},
            "status": {"$nin": ["completed", "cancelled"]},
            "$or": [
                {"assigned_to": {"$exists": False}},
                {"assigned_to": None},
            ],
        },
        {"_id": 0},
    ).sort("printed_at", 1).to_list(200)
    return await _enrich_orders_with_user(orders)


@api_router.get("/delivery/my-orders")
async def delivery_my_orders(agent: dict = Depends(require_delivery)):
    """Active deliveries only (accepted / in_transit). Delivered orders move
    immediately to the agent's archive tab."""
    query = {
        "assigned_to": agent["id"],
        "delivery_status": {"$in": ["accepted", "in_transit"]},
    }
    orders = await db.orders.find(query, {"_id": 0}).to_list(500)
    enriched = await _enrich_orders_with_user(orders)
    state_rank = {"accepted": 0, "in_transit": 1}
    enriched.sort(
        key=lambda o: (
            state_rank.get(o.get("delivery_status"), 9),
            -(_safe_ts(o.get("accepted_at"))),
        )
    )
    return enriched


def _safe_ts(iso: Optional[str]) -> float:
    if not iso:
        return 0.0
    try:
        return datetime.fromisoformat(iso).timestamp()
    except Exception:
        return 0.0


@api_router.get("/delivery/archive")
async def delivery_my_archive(agent: dict = Depends(require_delivery)):
    """Personal history of delivered orders for the logged-in agent.
    Reads from BOTH sources so the archive is instant:
      - Live `orders` where delivery_status='delivered' AND assigned_to=agent
      - `delivery_archive` rows (created by the nightly cron / manual archive)
    The lists are merged and de-duplicated by order_id.
    """
    live = await db.orders.find(
        {"assigned_to": agent["id"], "delivery_status": "delivered"},
        {"_id": 0},
    ).to_list(500)

    archived = await db.delivery_archive.find(
        {"delivery_agent_id": agent["id"]},
        {"_id": 0},
    ).to_list(2000)

    seen_order_ids = set()
    rows = []
    # Normalise live orders into archive shape
    for o in live:
        seen_order_ids.add(o["id"])
        items = o.get("items") or []
        rows.append({
            "id": f"live-{o['id']}",
            "order_id": o["id"],
            "delivery_agent_id": o.get("assigned_to"),
            "pickup_location": o.get("pickup_location"),
            "total": float(o.get("total") or 0),
            "items_count": sum(int(it.get("quantity", 1)) for it in items),
            "items_summary": ", ".join(
                f"{it.get('name','—')} × {it.get('quantity', 1)}" for it in items[:5]
            ),
            "delivered_at": o.get("delivered_at"),
            "accepted_at": o.get("accepted_at"),
            "is_live": True,
        })
    for r in archived:
        if r.get("order_id") in seen_order_ids:
            continue
        rows.append({**r, "is_live": False})

    # Sort newest first
    rows.sort(key=lambda r: r.get("delivered_at") or "", reverse=True)
    return rows


@api_router.post("/delivery/orders/{order_id}/accept")
async def delivery_accept_order(order_id: str, agent: dict = Depends(require_delivery)):
    """Accept an order. No cap on concurrent acceptances per agent."""
    o = await db.orders.find_one({"id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if not o.get("printed_at"):
        raise HTTPException(status_code=400, detail="هذا الطلب لم يتم طباعته بعد")
    if o.get("status") in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail="هذا الطلب مكتمل أو ملغي")
    if o.get("assigned_to") and o.get("delivery_status") not in (None, "failed"):
        raise HTTPException(status_code=400, detail="هذا الطلب مأخوذ من طرف مندوب آخر")
    accepted_at = datetime.now(timezone.utc).isoformat()
    await db.orders.update_one(
        {"id": order_id},
        {"$set": {
            "assigned_to": agent["id"],
            "delivery_status": "accepted",
            "accepted_at": accepted_at,
        }},
    )
    return {"message": "تم قبول الطلب", "order_id": order_id}


@api_router.post("/delivery/orders/{order_id}/in-transit")
async def delivery_mark_in_transit(order_id: str, agent: dict = Depends(require_delivery)):
    o = await db.orders.find_one({"id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if o.get("assigned_to") != agent["id"]:
        raise HTTPException(status_code=403, detail="هذا الطلب ماشي ديالك")
    now_iso = datetime.now(timezone.utc).isoformat()
    await db.orders.update_one(
        {"id": order_id},
        {"$set": {
            "delivery_status": "in_transit",
            "in_transit_at": now_iso,
        }},
    )

    # Build customer notification (WhatsApp link + record)
    customer = await db.users.find_one(
        {"id": o.get("user_id")},
        {"_id": 0, "name": 1, "phone": 1},
    ) or {}
    message = (
        f"مرحبا {customer.get('name') or ''} 👋\n"
        f"السائق فالطريق، غادي يوصل عندك دابا 🛵\n\n"
        f"📦 رقم الطلب: #{o.get('daily_number') or order_id[:6].upper()}\n"
        f"📍 نقطة الاستلام: {o.get('pickup_location') or '—'}\n"
        f"💰 المجموع: {round(o.get('total') or 0)} درهم\n\n"
        f"شكراً لطلبك من Snacky 🧡"
    ).strip()

    raw_phone = customer.get("phone") or ""
    digits = "".join(ch for ch in raw_phone if ch.isdigit())
    # Normalize to E.164-ish for wa.me (drop leading +, replace leading 0 with country code 212)
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) >= 9:
        digits = "212" + digits[1:]
    whatsapp_url = (
        f"https://wa.me/{digits}?text={requests.utils.quote(message)}"
        if digits else None
    )

    # Persist customer-facing notification (for future in-app display)
    try:
        await db.customer_notifications.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": o.get("user_id"),
            "order_id": order_id,
            "type": "delivery_in_transit",
            "message": message,
            "created_at": now_iso,
            "read": False,
        })
    except Exception as _:
        pass

    return {
        "message": "الطلب فالطريق",
        "order_id": order_id,
        "customer_name": customer.get("name"),
        "customer_phone": raw_phone,
        "notification_message": message,
        "whatsapp_url": whatsapp_url,
    }


@api_router.post("/delivery/orders/{order_id}/deliver")
async def delivery_mark_delivered(order_id: str, payload: DeliverConfirm, agent: dict = Depends(require_delivery)):
    o = await db.orders.find_one({"id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if o.get("assigned_to") != agent["id"]:
        raise HTTPException(status_code=403, detail="هذا الطلب ماشي ديالك")
    update = {
        "status": "completed",
        "delivery_status": "delivered",
        "delivered_at": datetime.now(timezone.utc).isoformat(),
    }
    if payload.paid_amount is not None:
        update["paid_amount"] = float(payload.paid_amount)
    await db.orders.update_one({"id": order_id}, {"$set": update})
    return {"message": "تم تسليم الطلب"}


@api_router.post("/delivery/orders/{order_id}/fail")
async def delivery_mark_failed(order_id: str, payload: DeliveryFail, agent: dict = Depends(require_delivery)):
    o = await db.orders.find_one({"id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if o.get("assigned_to") != agent["id"]:
        raise HTTPException(status_code=403, detail="هذا الطلب ماشي ديالك")
    await db.orders.update_one(
        {"id": order_id},
        {"$set": {
            "delivery_status": "failed",
            "failed_at": datetime.now(timezone.utc).isoformat(),
            "failed_reason": payload.reason or "",
            "assigned_to": None,
        }},
    )
    return {"message": "تم تسجيل فشل التسليم"}


@api_router.get("/delivery/earnings")
async def delivery_earnings(agent: dict = Depends(require_delivery)):
    now = datetime.now(timezone.utc)
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_week = start_today - timedelta(days=now.weekday())  # Monday

    async def stats(since_iso: str):
        pipeline = [
            {"$match": {
                "assigned_to": agent["id"],
                "delivery_status": "delivered",
                "delivered_at": {"$gte": since_iso},
            }},
            {"$group": {
                "_id": None,
                "count": {"$sum": 1},
                "total_collected": {"$sum": {"$ifNull": ["$paid_amount", "$total"]}},
            }},
        ]
        doc = await db.orders.aggregate(pipeline).to_list(1)
        return {
            "count": doc[0]["count"] if doc else 0,
            "total_collected": round(doc[0]["total_collected"] if doc else 0, 2),
        }

    today = await stats(start_today.isoformat())
    week = await stats(start_week.isoformat())
    return {"today": today, "week": week}


async def _enrich_orders_with_user(orders: list) -> list:
    user_ids = list({o["user_id"] for o in orders if o.get("user_id")})
    if not user_ids:
        return orders
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "name": 1, "phone": 1}
    ).to_list(1000)
    user_map = {u["id"]: u for u in users}
    enriched = []
    for o in orders:
        u = user_map.get(o["user_id"], {})
        enriched.append({
            **o,
            "user_name": u.get("name"),
            "user_phone": u.get("phone"),
        })
    return enriched


@api_router.patch("/admin/orders/{order_id}/status", response_model=AdminOrderOut)
async def admin_update_order_status(
    order_id: str,
    payload: OrderStatusUpdate,
    admin: dict = Depends(require_admin),
):
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="حالة غير صالحة")
    result = await db.orders.update_one({"id": order_id}, {"$set": {"status": payload.status}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    o = await db.orders.find_one({"id": order_id}, {"_id": 0})
    u = await db.users.find_one(
        {"id": o["user_id"]}, {"_id": 0, "name": 1, "email": 1, "phone": 1}
    ) or {}
    return AdminOrderOut(
        **o,
        user_name=u.get("name"),
        user_email=u.get("email"),
        user_phone=u.get("phone"),
    )


@api_router.get("/admin/stats")
async def admin_stats(admin: dict = Depends(require_admin)):
    total_orders = await db.orders.count_documents({})
    pending = await db.orders.count_documents({"status": "pending"})
    ready = await db.orders.count_documents({"status": "ready"})
    completed = await db.orders.count_documents({"status": "completed"})
    total_products = await db.products.count_documents({})
    total_users = await db.users.count_documents({"role": {"$ne": "admin"}})
    # Expected revenue: sum of all orders (excluding cancelled)
    expected_pipeline = [
        {"$match": {"status": {"$ne": "cancelled"}}},
        {"$group": {"_id": None, "revenue": {"$sum": "$total"}}},
    ]
    exp_doc = await db.orders.aggregate(expected_pipeline).to_list(1)
    revenue_expected = exp_doc[0]["revenue"] if exp_doc else 0
    # Realized revenue: sum of completed orders only
    realized_pipeline = [
        {"$match": {"status": "completed"}},
        {"$group": {"_id": None, "revenue": {"$sum": "$total"}}},
    ]
    real_doc = await db.orders.aggregate(realized_pipeline).to_list(1)
    revenue_realized = real_doc[0]["revenue"] if real_doc else 0
    return {
        "total_orders": total_orders,
        "pending": pending,
        "ready": ready,
        "completed": completed,
        "total_products": total_products,
        "total_users": total_users,
        "revenue": round(revenue_realized, 2),  # backward compat
        "revenue_expected": round(revenue_expected, 2),
        "revenue_realized": round(revenue_realized, 2),
    }


# ---------- Delivery: Heartbeat (online + location) ----------
ONLINE_WINDOW_SECONDS = 90


def _is_online(last_seen_iso: Optional[str]) -> bool:
    if not last_seen_iso:
        return False
    try:
        last = datetime.fromisoformat(last_seen_iso)
        return (datetime.now(timezone.utc) - last).total_seconds() < ONLINE_WINDOW_SECONDS
    except Exception:
        return False


@api_router.post("/delivery/heartbeat")
async def delivery_heartbeat(payload: DeliveryHeartbeat, agent: dict = Depends(require_delivery)):
    update = {"last_seen_at": datetime.now(timezone.utc).isoformat()}
    if payload.lat is not None and payload.lon is not None:
        update["last_lat"] = float(payload.lat)
        update["last_lon"] = float(payload.lon)
    await db.users.update_one({"id": agent["id"]}, {"$set": update})
    return {"ok": True}


# ---------- Admin: Delivery Platform ----------
@api_router.get("/admin/delivery/agents")
async def admin_delivery_agents(admin: dict = Depends(require_admin)):
    """Enhanced agent list with online status + today's order count + commission."""
    agents = await db.users.find(
        {"role": "delivery"},
        {"_id": 0, "id": 1, "name": 1, "phone": 1, "created_at": 1,
         "is_active": 1, "last_seen_at": 1, "last_lat": 1, "last_lon": 1,
         "commission_rate": 1},
    ).to_list(500)

    if not agents:
        return []

    start_today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    agent_ids = [a["id"] for a in agents]
    pipeline = [
        {"$match": {
            "assigned_to": {"$in": agent_ids},
            "accepted_at": {"$gte": start_today},
        }},
        {"$group": {
            "_id": "$assigned_to",
            "orders_today": {"$sum": 1},
            "delivered_today": {
                "$sum": {"$cond": [{"$eq": ["$delivery_status", "delivered"]}, 1, 0]}
            },
        }},
    ]
    stats_docs = await db.orders.aggregate(pipeline).to_list(500)
    stats_map = {d["_id"]: d for d in stats_docs}

    # Lifetime delivered sales per agent (sum of order total where delivered)
    sales_pipeline = [
        {"$match": {
            "assigned_to": {"$in": agent_ids},
            "delivery_status": "delivered",
        }},
        {"$group": {
            "_id": "$assigned_to",
            "total_sales": {"$sum": "$total"},
            "delivered_count": {"$sum": 1},
        }},
    ]
    sales_docs = await db.orders.aggregate(sales_pipeline).to_list(500)
    sales_map = {d["_id"]: d for d in sales_docs}

    result = []
    for a in agents:
        s = stats_map.get(a["id"], {})
        sales = sales_map.get(a["id"], {})
        rate = float(a.get("commission_rate") or 0)
        total_sales = round(float(sales.get("total_sales", 0) or 0), 2)
        commission_due = round(total_sales * rate / 100.0, 2)
        result.append({
            "id": a["id"],
            "name": a["name"],
            "phone": a["phone"],
            "is_active": a.get("is_active", True),
            "online": _is_online(a.get("last_seen_at")),
            "last_seen_at": a.get("last_seen_at"),
            "last_lat": a.get("last_lat"),
            "last_lon": a.get("last_lon"),
            "orders_today": s.get("orders_today", 0),
            "delivered_today": s.get("delivered_today", 0),
            "delivered_total": sales.get("delivered_count", 0),
            "total_sales": total_sales,
            "commission_rate": rate,
            "commission_due": commission_due,
            "created_at": a.get("created_at"),
        })
    return result


@api_router.patch("/admin/delivery/agents/{agent_id}/commission")
async def admin_set_agent_commission(
    agent_id: str,
    payload: AgentCommissionUpdate,
    admin: dict = Depends(require_admin),
):
    rate = float(payload.commission_rate)
    if rate < 0 or rate > 100:
        raise HTTPException(status_code=400, detail="النسبة خاصها تكون بين 0 و 100")
    result = await db.users.update_one(
        {"id": agent_id, "role": "delivery"},
        {"$set": {"commission_rate": rate}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="المندوب غير موجود")
    return {"ok": True, "commission_rate": rate}


@api_router.patch("/admin/delivery/agents/{agent_id}/active")
async def admin_toggle_agent_active(
    agent_id: str,
    payload: AgentActiveUpdate,
    admin: dict = Depends(require_admin),
):
    result = await db.users.update_one(
        {"id": agent_id, "role": "delivery"},
        {"$set": {"is_active": bool(payload.is_active)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="المندوب غير موجود")
    return {"ok": True, "is_active": payload.is_active}


# ---------- Agent Earnings (admin-only) ----------
class AgentEarningsArchivePayload(BaseModel):
    agent_id: Optional[str] = None  # None = archive all agents with positive earnings


async def _compute_agent_earnings(agent: dict) -> dict:
    """Compute current (unarchived) delivered sales + commission for an agent.
    Window = orders delivered after agent.last_earnings_archive_at (or all-time if never archived).
    """
    since = agent.get("last_earnings_archive_at")
    match = {
        "assigned_to": agent["id"],
        "delivery_status": "delivered",
    }
    if since:
        match["delivered_at"] = {"$gt": since}
    pipeline = [
        {"$match": match},
        {"$group": {
            "_id": None,
            "total_sales": {"$sum": "$total"},
            "orders_count": {"$sum": 1},
        }},
    ]
    docs = await db.orders.aggregate(pipeline).to_list(1)
    s = docs[0] if docs else {}
    total_sales = round(float(s.get("total_sales") or 0), 2)
    rate = float(agent.get("commission_rate") or 0)
    return {
        "agent_id": agent["id"],
        "agent_name": agent.get("name"),
        "agent_phone": agent.get("phone"),
        "commission_rate": rate,
        "orders_count": int(s.get("orders_count") or 0),
        "total_sales": total_sales,
        "commission_due": round(total_sales * rate / 100.0, 2),
        "since": since,
    }


@api_router.get("/admin/agents/earnings")
async def admin_agents_earnings_current(admin: dict = Depends(require_admin)):
    """List each delivery agent with current (unarchived) earnings."""
    agents = await db.users.find(
        {"role": "delivery"},
        {"_id": 0, "id": 1, "name": 1, "phone": 1,
         "commission_rate": 1, "last_earnings_archive_at": 1},
    ).to_list(500)
    rows = []
    for a in agents:
        rows.append(await _compute_agent_earnings(a))
    rows.sort(key=lambda r: r.get("commission_due", 0), reverse=True)
    return rows


@api_router.post("/admin/agents/earnings/archive")
async def admin_archive_agent_earnings(
    payload: AgentEarningsArchivePayload,
    admin: dict = Depends(require_admin),
):
    """Snapshot current earnings → save to archive → reset counters for next period."""
    query = {"role": "delivery"}
    if payload.agent_id:
        query["id"] = payload.agent_id
    agents = await db.users.find(
        query,
        {"_id": 0, "id": 1, "name": 1, "phone": 1,
         "commission_rate": 1, "last_earnings_archive_at": 1},
    ).to_list(500)
    now_iso = datetime.now(timezone.utc).isoformat()
    archived = []
    for a in agents:
        snap = await _compute_agent_earnings(a)
        if snap["orders_count"] == 0:
            continue
        archive_id = str(uuid.uuid4())
        doc = {
            "id": archive_id,
            "agent_id": a["id"],
            "agent_name": a.get("name"),
            "agent_phone": a.get("phone"),
            "commission_rate": snap["commission_rate"],
            "orders_count": snap["orders_count"],
            "total_sales": snap["total_sales"],
            "commission_due": snap["commission_due"],
            "period_from": snap.get("since"),
            "period_to": now_iso,
            "archived_at": now_iso,
            "archived_by": admin["id"],
        }
        await db.agent_earnings_archive.insert_one(doc)
        doc.pop("_id", None)
        archived.append(doc)
        await db.users.update_one(
            {"id": a["id"]},
            {"$set": {"last_earnings_archive_at": now_iso}},
        )
    return {"archived_count": len(archived), "records": archived}


@api_router.get("/admin/agents/earnings/archive")
async def admin_list_agent_earnings_archive(
    agent_id: Optional[str] = None,
    admin: dict = Depends(require_admin),
):
    query = {}
    if agent_id:
        query["agent_id"] = agent_id
    rows = await db.agent_earnings_archive.find(query, {"_id": 0}).sort(
        "archived_at", -1
    ).to_list(2000)
    return rows


@api_router.delete("/admin/agents/earnings/archive/{record_id}")
async def admin_delete_agent_earnings_archive(
    record_id: str,
    admin: dict = Depends(require_admin),
):
    result = await db.agent_earnings_archive.delete_one({"id": record_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="السجل غير موجود")
    return {"ok": True}


@api_router.get("/admin/delivery/orders")
async def admin_delivery_orders(
    status: Optional[str] = None,
    admin: dict = Depends(require_admin),
):
    """List orders relevant to delivery: ready+printed, accepted, delivered, failed.
    status filter: pending_pickup | in_delivery | delivered | failed | all
    """
    # Base: anything printed OR has a delivery_status
    base_query = {
        "$or": [
            {"printed_at": {"$exists": True, "$ne": None}},
            {"delivery_status": {"$exists": True, "$ne": None}},
        ]
    }
    orders = await db.orders.find(base_query, {"_id": 0}).sort("created_at", -1).to_list(500)

    # Categorize each order with a derived delivery_state
    def derive(o):
        ds = o.get("delivery_status")
        s = o.get("status")
        if ds == "delivered":
            return "delivered"
        if ds in ("accepted", "in_transit"):
            return "in_delivery"
        if ds == "failed":
            return "failed"
        if o.get("printed_at") and not o.get("assigned_to") and s not in ("completed", "cancelled"):
            return "pending_pickup"
        return "other"

    for o in orders:
        o["delivery_state"] = derive(o)

    if status and status != "all":
        orders = [o for o in orders if o["delivery_state"] == status]

    # Enrich with agent name + customer info
    agent_ids = list({o["assigned_to"] for o in orders if o.get("assigned_to")})
    agents = await db.users.find(
        {"id": {"$in": agent_ids}}, {"_id": 0, "id": 1, "name": 1, "phone": 1}
    ).to_list(500) if agent_ids else []
    agent_map = {a["id"]: a for a in agents}

    user_ids = list({o["user_id"] for o in orders if o.get("user_id")})
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "name": 1, "phone": 1}
    ).to_list(1000) if user_ids else []
    user_map = {u["id"]: u for u in users}

    for o in orders:
        u = user_map.get(o.get("user_id"), {})
        a = agent_map.get(o.get("assigned_to"))
        o["user_name"] = u.get("name")
        o["user_phone"] = u.get("phone")
        o["agent_name"] = a["name"] if a else None
        o["agent_phone"] = a["phone"] if a else None
    return orders


@api_router.get("/admin/delivery/stats")
async def admin_delivery_stats(admin: dict = Depends(require_admin)):
    now = datetime.now(timezone.utc)
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat()

    # Delivered today + total cash collected today
    pipeline_today = [
        {"$match": {
            "delivery_status": "delivered",
            "delivered_at": {"$gte": start_today},
        }},
        {"$group": {
            "_id": None,
            "delivered_count": {"$sum": 1},
            "total_cash": {"$sum": {"$ifNull": ["$paid_amount", "$total"]}},
        }},
    ]
    today_doc = await db.orders.aggregate(pipeline_today).to_list(1)
    delivered_today = today_doc[0]["delivered_count"] if today_doc else 0
    total_cash_today = round(today_doc[0]["total_cash"], 2) if today_doc else 0

    # Avg delivery time today: delivered_at - accepted_at (in minutes)
    delivered_orders = await db.orders.find(
        {"delivery_status": "delivered", "delivered_at": {"$gte": start_today}},
        {"_id": 0, "accepted_at": 1, "delivered_at": 1},
    ).to_list(500)
    durations = []
    for o in delivered_orders:
        try:
            if o.get("accepted_at") and o.get("delivered_at"):
                a = datetime.fromisoformat(o["accepted_at"])
                d = datetime.fromisoformat(o["delivered_at"])
                durations.append((d - a).total_seconds() / 60.0)
        except Exception:
            pass
    avg_delivery_minutes = round(sum(durations) / len(durations), 1) if durations else 0

    # Top agent today (by delivered count)
    pipeline_top = [
        {"$match": {
            "delivery_status": "delivered",
            "delivered_at": {"$gte": start_today},
        }},
        {"$group": {
            "_id": "$assigned_to",
            "count": {"$sum": 1},
            "cash": {"$sum": {"$ifNull": ["$paid_amount", "$total"]}},
        }},
        {"$sort": {"count": -1}},
        {"$limit": 1},
    ]
    top_doc = await db.orders.aggregate(pipeline_top).to_list(1)
    top_agent = None
    if top_doc and top_doc[0].get("_id"):
        u = await db.users.find_one({"id": top_doc[0]["_id"]}, {"_id": 0, "name": 1, "phone": 1})
        top_agent = {
            "name": u["name"] if u else "—",
            "phone": u["phone"] if u else "",
            "count": top_doc[0]["count"],
            "cash": round(top_doc[0]["cash"], 2),
        }

    # Active counts
    in_delivery = await db.orders.count_documents({"delivery_status": {"$in": ["accepted", "in_transit"]}})
    pending_pickup = await db.orders.count_documents({
        "printed_at": {"$exists": True, "$ne": None},
        "status": {"$nin": ["completed", "cancelled"]},
        "$or": [{"assigned_to": {"$exists": False}}, {"assigned_to": None}],
    })

    # Online agents count
    all_agents = await db.users.find(
        {"role": "delivery"}, {"_id": 0, "last_seen_at": 1}
    ).to_list(500)
    online_agents = sum(1 for a in all_agents if _is_online(a.get("last_seen_at")))

    return {
        "delivered_today": delivered_today,
        "total_cash_today": total_cash_today,
        "avg_delivery_minutes": avg_delivery_minutes,
        "top_agent": top_agent,
        "in_delivery": in_delivery,
        "pending_pickup": pending_pickup,
        "online_agents": online_agents,
        "total_agents": len(all_agents),
    }


@api_router.get("/admin/delivery/live")
async def admin_delivery_live(admin: dict = Depends(require_admin)):
    """Map data: online agents (with coords) + currently-in-delivery orders count per agent."""
    agents = await db.users.find(
        {"role": "delivery"},
        {"_id": 0, "id": 1, "name": 1, "phone": 1, "last_seen_at": 1,
         "last_lat": 1, "last_lon": 1, "is_active": 1},
    ).to_list(500)

    online_agents = []
    for a in agents:
        if not _is_online(a.get("last_seen_at")):
            continue
        if a.get("last_lat") is None or a.get("last_lon") is None:
            continue
        online_agents.append({
            "id": a["id"],
            "name": a["name"],
            "phone": a["phone"],
            "lat": a["last_lat"],
            "lon": a["last_lon"],
            "last_seen_at": a.get("last_seen_at"),
            "is_active": a.get("is_active", True),
        })

    # Active orders (in_delivery)
    active = await db.orders.find(
        {"delivery_status": {"$in": ["accepted", "in_transit"]}},
        {"_id": 0, "id": 1, "pickup_location": 1, "total": 1, "assigned_to": 1,
         "accepted_at": 1, "user_id": 1},
    ).to_list(500)
    # Count per agent + small list
    agent_active_count = {}
    for o in active:
        a_id = o.get("assigned_to")
        if a_id:
            agent_active_count[a_id] = agent_active_count.get(a_id, 0) + 1

    for a in online_agents:
        a["active_orders"] = agent_active_count.get(a["id"], 0)

    return {
        "agents": online_agents,
        "active_orders": active,
        "reference_lat": float(os.environ.get("FST_LAT", "32.3740")),
        "reference_lon": float(os.environ.get("FST_LON", "-6.3199")),
    }


# ---------- Seeding ----------
# Note: Default sauces removed at admin's request. Sauces are now per-product
# and must be defined explicitly by the admin from the dashboard.
SAUCE_OPTIONS = []

DEMO_PRODUCTS = [
    {
        "id": "p-tacos-mix",
        "name": "طاكوس ميكس",
        "description": "طاكوس ميكس بالدجاج واللحم المفروم",
        "price": 45,
        "category": "طاكوس",
        "image_url": "https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": True,
        "sauces": SAUCE_OPTIONS,
    },
    {
        "id": "p-tacos-chicken",
        "name": "طاكوس دجاج",
        "description": "طاكوس دجاج طري مع البطاطس المقلية",
        "price": 35,
        "category": "طاكوس",
        "image_url": "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": True,
        "sauces": SAUCE_OPTIONS,
    },
    {
        "id": "p-tacos-beef",
        "name": "طاكوس لحم",
        "description": "طاكوس باللحم المفروم مع البطاطس",
        "price": 40,
        "category": "طاكوس",
        "image_url": "https://images.unsplash.com/photo-1599974579688-8dbdd335c77f?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": True,
        "sauces": SAUCE_OPTIONS,
    },
    {
        "id": "p-sandwich-club",
        "name": "ساندويتش كلوب",
        "description": "ساندويتش كلوب بالدجاج المدخن والخس والمايونيز",
        "price": 30,
        "category": "ساندويتش",
        "image_url": "https://images.unsplash.com/photo-1553909489-cd47e0907980?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
    {
        "id": "p-sandwich-beef",
        "name": "ساندويتش لحم",
        "description": "ساندويتش لحم مشوي مع صلصة الباربكيو",
        "price": 38,
        "category": "ساندويتش",
        "image_url": "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
    {
        "id": "p-pastichio-chicken",
        "name": "باستيشيو دجاج",
        "description": "باستيشيو الدجاج اللذيذ مع الجبن الذائب",
        "price": 40,
        "category": "باستيشيو",
        "image_url": "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
    {
        "id": "p-pastichio-mix",
        "name": "باستيشيو ميكس",
        "description": "باستيشيو ميكس لحم ودجاج بالجبن",
        "price": 50,
        "category": "باستيشيو",
        "image_url": "https://images.unsplash.com/photo-1603662953679-1a32f2155b34?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
    {
        "id": "p-drink-cola",
        "name": "كوكا كولا",
        "description": "مشروب غازي بارد ومنعش",
        "price": 10,
        "category": "مشروبات",
        "image_url": "https://images.unsplash.com/photo-1629203851122-3726ecdf080e?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
    {
        "id": "p-drink-orange",
        "name": "عصير برتقال طبيعي",
        "description": "عصير برتقال طازج 100%",
        "price": 15,
        "category": "مشروبات",
        "image_url": "https://images.unsplash.com/photo-1600271886742-f049cd451bba?crop=entropy&cs=srgb&fm=jpg&w=800&q=80",
        "requires_sauce": False,
        "sauces": [],
    },
]


async def seed_products():
    """Seed demo products ONCE on first ever startup.
    Once the admin has interacted with products (added/deleted),
    we never recreate demo products automatically."""
    marker = await db.settings.find_one({"key": "initial_products_seeded"})
    if marker:
        return  # Already seeded once; respect admin's product list

    # If marker doesn't exist BUT products already exist in DB (e.g., from previous
    # legacy seed before this guard was added), treat as already seeded.
    product_count = await db.products.count_documents({})
    if product_count > 0:
        await db.settings.insert_one({
            "key": "initial_products_seeded",
            "value": True,
            "seeded_at": datetime.now(timezone.utc).isoformat(),
            "reason": "auto-marker (products already existed)",
        })
        logging.info("Skipped seeding - products already existed; marker set")
        return

    # First-time seed (empty DB)
    for p in DEMO_PRODUCTS:
        await db.products.update_one(
            {"id": p["id"]},
            {"$set": dict(p)},
            upsert=True,
        )
    await db.settings.insert_one({
        "key": "initial_products_seeded",
        "value": True,
        "seeded_at": datetime.now(timezone.utc).isoformat(),
    })
    logging.info(f"Initial seed: inserted {len(DEMO_PRODUCTS)} demo products")


async def seed_admin():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@snacky.ma")
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin@Snacky2026")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": "Admin",
            "email": admin_email,
            "phone": "+212600000000",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.products.create_index("id", unique=True)
    await db.orders.create_index("user_id")
    await seed_admin()
    await seed_products()
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    _start_scheduler()


# ---------- Scheduler: nightly auto-archive at 00:00 Africa/Casablanca ----------
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

_scheduler: Optional[AsyncIOScheduler] = None


async def _nightly_archive_job():
    try:
        result = await _perform_archive(label_override=None, admin_doc=None)
        if result:
            logger.info(
                "Auto-archive completed: %s orders archived (snapshot %s, label=%s)",
                result["archived_count"], result["snapshot_id"], result["label"],
            )
        else:
            logger.info("Auto-archive skipped: no active orders.")
    except Exception:
        logger.exception("Auto-archive failed")


def _start_scheduler():
    global _scheduler
    if _scheduler is not None:
        return
    try:
        from zoneinfo import ZoneInfo
        tz = ZoneInfo("Africa/Casablanca")
    except Exception:
        tz = None
    _scheduler = AsyncIOScheduler(timezone=tz)
    # Every day at 00:00 local time
    _scheduler.add_job(
        _nightly_archive_job,
        CronTrigger(hour=0, minute=0),
        id="nightly_archive",
        replace_existing=True,
        misfire_grace_time=3600,  # tolerate up to 1h late if process was down
    )
    _scheduler.start()
    logger.info("Scheduler started (Africa/Casablanca). Next nightly archive: %s",
                _scheduler.get_job("nightly_archive").next_run_time)


# ---------- App config ----------
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    global _scheduler
    if _scheduler is not None:
        try:
            _scheduler.shutdown(wait=False)
        except Exception:
            pass
        _scheduler = None
    client.close()
