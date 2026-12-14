import os
import re
import uuid
import base64
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Query, Body, status, Request, Response, File, UploadFile, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
import bcrypt
import jwt

from database import (
    products_col,
    collections_col,
    orders_col,
    payments_col,
    banners_col,
    promo_banner_col,
    seasonal_banners_col,
    reviews_col,
    coupons_col,
    inquiries_col,
    newsletter_col,
    settings_col,
    diya_showcase_col,
    faqs_col,
    blogs_col,
    carts_col,
    users_col,
    activities_col,
    email_logs_col,
    reset_codes_col,
    sections_col,
    policies_col,
    product_questions_col,
    permanent_offers_col,
    subscriptions_col,
    stock_alerts_col,
)
from email_service import (
    get_newsletter_email_config,
    send_community_welcome_email,
    notify_subscribers_of_addition,
    send_weekly_digest_to_subscribers,
    send_custom_community_broadcast,
    weekly_digest_scheduler_loop,
)

def _is_production_env() -> bool:
    return (
        os.getenv("NODE_ENV", "").lower() == "production"
        or os.getenv("ENVIRONMENT", "").lower() == "production"
        or os.getenv("ENV", "").lower() == "production"
        or bool(os.getenv("RENDER"))
        or bool(os.getenv("RAILWAY_ENVIRONMENT"))
        or bool(os.getenv("VERCEL"))
        or bool(os.getenv("FLY_APP_NAME"))
    )


_DEV_JWT_FALLBACK = "vedapavitra-sacred-dev-jwt-secret-key-108"
_ENV_JWT_SECRET = (os.getenv("JWT_SECRET") or os.getenv("AUTH_SECRET") or "").strip()
if _is_production_env() and (not _ENV_JWT_SECRET or _ENV_JWT_SECRET == _DEV_JWT_FALLBACK):
    raise RuntimeError(
        "Security configuration error: JWT_SECRET (or AUTH_SECRET) must be set to a strong non-default secret in production."
    )
JWT_SECRET = _ENV_JWT_SECRET or _DEV_JWT_FALLBACK

_AUTH_RATE_BUCKETS: Dict[str, List[float]] = {}


def _enforce_rate_limit(bucket_key: str, max_requests: int = 12, window_seconds: int = 300) -> None:
    now_ts = datetime.now(timezone.utc).timestamp()
    hits = [ts for ts in _AUTH_RATE_BUCKETS.get(bucket_key, []) if (now_ts - ts) < window_seconds]
    if len(hits) >= max_requests:
        raise HTTPException(
            status_code=429,
            detail="Too many attempts. Please wait a few minutes and try again.",
        )
    hits.append(now_ts)
    _AUTH_RATE_BUCKETS[bucket_key] = hits

app = FastAPI(
    title="VedaPavitra Spiritual Commerce API",
    description="High-performance FastAPI & MongoDB backend for VedaPavitra pure Vedic wellness e-commerce.",
    version="2.0.0",
)

# Static Uploads directory mount
UPLOADS_DIR = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

# Enable CORS for React frontend (Vite default 5173, Next/preview 3000, 8000, and explicitly configured domains)
ALLOWED_ORIGINS_ENV = os.getenv("ALLOWED_ORIGINS", "")
if ALLOWED_ORIGINS_ENV:
    allowed_origins = [o.strip().rstrip("/") for o in ALLOWED_ORIGINS_ENV.split(",") if o.strip()]
else:
    allowed_origins = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]
    for env_key in ("FRONTEND_URL", "SITE_BASE_URL", "RENDER_EXTERNAL_URL"):
        val = (os.getenv(env_key) or "").strip().rstrip("/")
        if val and val not in allowed_origins:
            allowed_origins.append(val)
    vercel_url = (os.getenv("VERCEL_URL") or "").strip()
    if vercel_url:
        full_vercel = vercel_url if vercel_url.startswith("http") else f"https://{vercel_url}"
        if full_vercel not in allowed_origins:
            allowed_origins.append(full_vercel)

CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


from bson import ObjectId


_SENSITIVE_USER_KEYS = {"password", "passwordHash"}


def clean_mongo_value(val: Any) -> Any:
    if isinstance(val, ObjectId):
        return str(val)
    elif isinstance(val, dict):
        return {k: clean_mongo_value(v) for k, v in val.items() if k not in _SENSITIVE_USER_KEYS}
    elif isinstance(val, list):
        return [clean_mongo_value(v) for v in val]
    return val


def clean_mongo_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not doc:
        return None
    return clean_mongo_value(doc)


def clean_mongo_docs(docs: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    return [clean_mongo_doc(d) for d in docs]


# ==============================================================================
# Health Check
# ==============================================================================
@app.get("/health")
@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "VedaPavitra FastAPI Backend",
        "database": "MongoDB (vedapavitra_db)",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# ==============================================================================
# Authentication API
# ==============================================================================
def create_jwt_token(user: Dict[str, Any]) -> str:
    payload = {
        "id": user.get("id"),
        "email": user.get("email"),
        "role": user.get("role", "CUSTOMER"),
        "name": f"{user.get('firstName', '')} {user.get('lastName', '')}".strip(),
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def get_authenticated_user_from_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload
    except Exception:
        return None


def _resolve_cookie_flags(request: Request) -> Dict[str, Any]:
    """Resolve cookie Secure + SameSite flags for localhost HTTP, Vercel HTTPS proxy, or cross-origin HTTPS."""
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip().lower()
    is_https = proto == "https"
    req_host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip().lower()
    origin = (request.headers.get("origin") or "").strip().lower()
    origin_host = origin.split("://", 1)[1].split("/", 1)[0] if "://" in origin else ""
    is_cross_site = bool(is_https and origin_host and req_host and origin_host != req_host)
    return {
        "httponly": True,
        "secure": is_https,
        "samesite": "none" if is_cross_site else "lax",
        "path": "/",
    }


def set_session_cookie(response: Response, request: Request, token: str) -> None:
    flags = _resolve_cookie_flags(request)
    response.set_cookie(
        key="vedapavitra_session",
        value=token,
        max_age=60 * 60 * 24 * 7,
        **flags,
    )


def clear_session_cookie(response: Response, request: Request) -> None:
    flags = _resolve_cookie_flags(request)
    response.delete_cookie(
        key="vedapavitra_session",
        path=flags["path"],
        secure=flags["secure"],
        httponly=flags["httponly"],
        samesite=flags["samesite"],
    )


async def _verify_live_admin_payload(payload: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not payload or payload.get("role") not in ("ADMIN", "SUPER_ADMIN"):
        return None
    uid = payload.get("id")
    uemail = (payload.get("email") or "").strip().lower()
    user_doc = None
    if uid:
        user_doc = await users_col.find_one({"id": uid})
    if not user_doc and uemail:
        user_doc = await users_col.find_one({"email": uemail})
    if not user_doc:
        return None
    if user_doc.get("status") in ("SUSPENDED", "BLOCKED"):
        return None
    if user_doc.get("role") not in ("ADMIN", "SUPER_ADMIN"):
        return None
    return {
        "id": user_doc.get("id"),
        "email": user_doc.get("email"),
        "role": user_doc.get("role"),
        "name": f"{user_doc.get('firstName', '')} {user_doc.get('lastName', '')}".strip(),
    }


async def require_admin_user(request: Request) -> Dict[str, Any]:
    """Ensures caller has valid administrative JWT token or admin API credentials."""
    # 1. Check API Key header
    admin_api_key = os.getenv("ADMIN_API_KEY", "")
    header_key = request.headers.get("X-Admin-Key")
    if admin_api_key and header_key and header_key == admin_api_key:
        return {"id": "admin-system", "role": "SUPER_ADMIN", "email": "admin@vedapavitra.com"}

    # 2. Check Bearer Authorization header first (explicit client token)
    auth_header = request.headers.get("Authorization")
    bearer_token = None
    if auth_header and auth_header.startswith("Bearer "):
        bearer_token = auth_header[7:].strip()

    if bearer_token:
        payload = await _verify_live_admin_payload(get_authenticated_user_from_token(bearer_token))
        if payload:
            return payload

    # 3. Check X-Admin-Token header
    x_admin_token = request.headers.get("X-Admin-Token")
    if x_admin_token:
        payload = await _verify_live_admin_payload(get_authenticated_user_from_token(x_admin_token))
        if payload:
            return payload

    # 4. Check session cookie
    cookie_token = request.cookies.get("vedapavitra_session")
    if cookie_token:
        payload = await _verify_live_admin_payload(get_authenticated_user_from_token(cookie_token))
        if payload:
            return payload

    # 5. If any token was supplied but belongs to a non-admin / demoted / suspended user, raise 403
    eval_token = bearer_token or cookie_token or x_admin_token
    if eval_token:
        eval_payload = get_authenticated_user_from_token(eval_token)
        if eval_payload:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access forbidden: Restricted to store administrators.",
            )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Administrative authorization required. Please log in as an administrator.",
    )


DEFAULT_SECTIONS = [
    {
        "id": "hero_slider",
        "key": "hero_slider",
        "title": "Hero Carousel & Festival Banners",
        "subtitle": "Auto-rotating promotional slides with sacred call-to-actions",
        "category": "Header & Hero",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 1,
    },
    {
        "id": "rituals_grid",
        "key": "rituals_grid",
        "title": "Sacred Rituals Category Grid",
        "subtitle": "Explore by daily puja, havan, and meditation moments",
        "category": "Catalog",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 2,
    },
    {
        "id": "bestsellers",
        "key": "bestsellers",
        "title": "Pure Handcrafted Bestsellers",
        "subtitle": "Most cherished formulations loved by thousands of devotees",
        "category": "Catalog",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 3,
    },
    {
        "id": "seasonal_strip",
        "key": "seasonal_strip",
        "title": "Seasonal & Festival Banner Strip",
        "subtitle": "Mid-page highlighting seasonal puja muhurats & celebrations",
        "category": "Promotions",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 4,
    },
    {
        "id": "interactive_3d_diya",
        "key": "interactive_3d_diya",
        "title": "Interactive 3D Akhand Diya & Living Jyot",
        "subtitle": "WebGL 3D brass diya with temple bell ringing audio",
        "subtitle": "WebGL 3D brass diya with interactive flame showcase",
        "category": "Interactive 3D",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 5,
    },
    {
        "id": "samagri_builder",
        "key": "samagri_builder",
        "title": "Pooja Samagri Kit Builder",
        "subtitle": "Interactive step-by-step custom ritual bundle configurator",
        "category": "Interactive",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 6,
    },
    {
        "id": "three_d_story",
        "key": "three_d_story",
        "title": "3D Devotional Journey Story Pinning",
        "subtitle": "360-degree interactive product storytelling experience",
        "category": "Interactive 3D",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 7,
    },
    {
        "id": "fragrance_wheel",
        "key": "fragrance_wheel",
        "title": "Gandhashastra Fragrance & Mood Wheel",
        "subtitle": "Interactive wheel matching scents to spiritual intentions",
        "category": "Interactive",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 8,
    },
    {
        "id": "promotional_hampers",
        "key": "promotional_hampers",
        "title": "Curated Festive Hampers & Combos",
        "subtitle": "Special boxed editions for gifting and complete havans",
        "category": "Promotions",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 9,
    },
    {
        "id": "vedic_philosophy",
        "key": "vedic_philosophy",
        "title": "Vedic Philosophy & Gau Seva Mission",
        "subtitle": "Ethical commitments to indigenous cows and temple flower recycling",
        "category": "Brand Story",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 10,
    },
    {
        "id": "devotee_testimonials",
        "key": "devotee_testimonials",
        "title": "Devotee Testimonials & Video Wall",
        "subtitle": "Reviews from temple priests and sacred households",
        "category": "Social Proof",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 11,
    },
    {
        "id": "faqs_accordion",
        "key": "faqs_accordion",
        "title": "Sacred Devotional FAQs",
        "subtitle": "Answers about ingredients, charcoal-free purity, and shipping",
        "category": "Support",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 12,
    },
    {
        "id": "announcement_bar",
        "key": "announcement_bar",
        "title": "Top Sacred Announcement Bar",
        "subtitle": "Top strip for alerts, coupon codes, and shipping notifications",
        "category": "Header & Hero",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 13,
    },
    {
        "id": "devotional_rag_chatbot",
        "key": "devotional_rag_chatbot",
        "title": "Devotional RAG AI Assistant",
        "subtitle": "Floating AI guidance on Gandhashastra, puja vidhi, and samagri",
        "category": "AI & Widgets",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 14,
    },
    {
        "id": "floating_whatsapp",
        "key": "floating_whatsapp",
        "title": "Floating WhatsApp Support Button",
        "subtitle": "Instant devotee inquiry link to WhatsApp care team",
        "category": "Support",
        "isEnabled": True,
        "isDeleted": False,
        "sortOrder": 15,
    },
]


_ADMIN_SEED_PWD = (os.getenv("ADMIN_DEFAULT_PASSWORD") or "admin123").strip()

DEFAULT_USERS = [
    {
        "id": "user-admin",
        "email": "admin@vedapavitra.com",
        "passwordHash": bcrypt.hashpw(_ADMIN_SEED_PWD.encode("utf-8"), bcrypt.gensalt(10)).decode("utf-8"),
        "firstName": "Vedic",
        "lastName": "Admin",
        "phone": "+919876543210",
        "role": "SUPER_ADMIN",
        "status": "ACTIVE",
        "isEmailVerified": True,
        "shippingAddress": {
            "fullName": "Vedic Admin",
            "phone": "+919876543210",
            "streetLine1": "Plot 42, Udyog Vihar",
            "streetLine2": "Sahibabad",
            "city": "Ghaziabad",
            "state": "Uttar Pradesh",
            "postalCode": "201010",
        },
        "orders": [],
        "activities": [],
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": "user-demo-customer",
        "email": "customer@vedapavitra.com",
        "passwordHash": bcrypt.hashpw("customer123".encode("utf-8"), bcrypt.gensalt(10)).decode("utf-8"),
        "firstName": "Rohan",
        "lastName": "Verma",
        "phone": "+919811223344",
        "role": "CUSTOMER",
        "status": "ACTIVE",
        "isEmailVerified": True,
        "shippingAddress": {
            "fullName": "Rohan Verma",
            "phone": "+919811223344",
            "streetLine1": "14/B, Lotus Temple Road",
            "streetLine2": "Kalkaji",
            "city": "New Delhi",
            "state": "Delhi",
            "postalCode": "110019",
        },
        "orders": [],
        "activities": [],
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    },
]

DEFAULT_POLICIES = {
    "shippingPolicy": (
        "## Sacred Delivery & Pan-India Dispatch Policy\n\n"
        "At VedaPavitra, every order is consecrated and dispatched within 24–48 hours from our Vedic sanctum in Uttar Pradesh. "
        "We offer complimentary expedited shipping across all PIN codes in India for orders above ₹499. "
        "Standard delivery timeline ranges from 3 to 6 business days depending on your postal circle. "
        "Real-time SMS and courier tracking links are dispatched immediately upon transit handover."
    ),
    "returnRefundPolicy": (
        "## Transit Protection & Sanctity Guarantee\n\n"
        "Due to the consecrated spiritual nature of Gandhashastra samagri and pure botanical oils, items once unsealed cannot be returned. "
        "However, if your sacred consignment experiences any transit damage or breakage, we offer 100% free doorstep replacement or instant refund. "
        "Simply send photos of the parcel within 48 hours of delivery to care@vedapavitra.com or WhatsApp +91 98765 43210."
    ),
    "privacyPolicy": (
        "## Devotee Privacy & Sanctum Security\n\n"
        "Your personal data (name, devotional address, phone, email) is encrypted under strict 256-bit SSL protocols. "
        "VedaPavitra adheres to zero data-sharing policies. We never sell, rent, or lease devotee records to third-party advertising syndicates."
    ),
    "termsAndConditions": (
        "## Terms of Service & Spiritual Commerce Ethics\n\n"
        "All purchases of VedaPavitra pure bambooless incense, organic havan cups, and attars are governed by the Consumer Protection Act and Indian E-Commerce Rules. "
        "All formulations are 100% charcoal-free, crafted in accordance with Gandhashastra scriptures."
    ),
    "updatedAt": datetime.now(timezone.utc).isoformat(),
}


DEFAULT_PERMANENT_OFFERS = [
    {
        "id": "offer-3-for-1099",
        "code": "BUNDLE_3_1099_FREE_2",
        "title": "Pick any 3 scents",
        "subtitle": "Your 2 free bonus gifts are included",
        "barLabel": "Any 3 packs ₹1,099",
        "barText": "Any 3 packs ₹1,099",
        "barSublabel": "+ a free attar spray + 2 free stands",
        "barSubtext": "+ a free attar spray + 2 free stands",
        "ctaText": "Choose my 3",
        "modalHeading": "Pick any 3 scents",
        "modalSubheading": "Your 2 free bonus gifts are included",
        "requiredCount": 3,
        "bundlePrice": 1099,
        "allowFreeGifts": True,
        "isEnabled": True,
        "freeItems": [
            {
                "id": "free-gift-1",
                "title": "100 ml Chandan Attar",
                "subtitle": "Free",
                "imageUrl": "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80",
                "image": "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80",
                "productId": "prod-kannauj-gulab-attar",
                "variantId": "var-at-50",
            },
            {
                "id": "free-gift-2",
                "title": "2 Incense Stands",
                "subtitle": "Free",
                "imageUrl": "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=400&q=80",
                "image": "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=400&q=80",
                "productId": "prod-solid-brass-diya",
                "variantId": "var-bd-01",
            },
        ],
        "eligibleCategoryIds": [],
        "eligibleProductIds": [],
        "sortOrder": 1,
    },
    {
        "id": "offer-3-for-999",
        "code": "BUNDLE_3_999",
        "title": "Pick any 3 products",
        "subtitle": "All 3 sacred products just ₹999",
        "barLabel": "Any 3 products ₹999",
        "barText": "Any 3 products ₹999",
        "barSublabel": "Pick any 3 favorites flat ₹999",
        "barSubtext": "Pick any 3 favorites flat ₹999",
        "ctaText": "Pick any 3",
        "modalHeading": "Pick any 3 products",
        "modalSubheading": "All 3 sacred products just ₹999",
        "requiredCount": 3,
        "bundlePrice": 999,
        "allowFreeGifts": False,
        "isEnabled": True,
        "freeItems": [],
        "eligibleCategoryIds": [],
        "eligibleProductIds": [],
        "sortOrder": 2,
    },
]


def _normalize_permanent_offer(doc: Dict[str, Any]) -> Dict[str, Any]:
    d = dict(doc)
    bar_lbl = d.get("barLabel") or d.get("barText") or ""
    bar_sub = d.get("barSublabel") or d.get("barSubtext") or ""
    if d.get("id") == "offer-3-for-1099" and bar_sub == "+ 2 free bonus gifts included":
        bar_sub = "+ a free attar spray + 2 free stands"
    d["barLabel"] = bar_lbl
    d["barText"] = bar_lbl
    d["barSublabel"] = bar_sub
    d["barSubtext"] = bar_sub
    d["subtitle"] = d.get("subtitle") or d.get("modalSubheading") or ""
    d["modalHeading"] = d.get("modalHeading") or d.get("title") or ""
    d["modalSubheading"] = d["subtitle"]
    norm_free = []
    for fg in d.get("freeItems") or []:
        if isinstance(fg, dict):
            g = dict(fg)
            img = g.get("imageUrl") or g.get("image") or ""
            g["imageUrl"] = img
            g["image"] = img
            norm_free.append(g)
    d["freeItems"] = norm_free
    return d


async def ensure_permanent_offers_seeded() -> List[Dict[str, Any]]:
    offers = await permanent_offers_col.find({}).sort("sortOrder", 1).to_list(length=20)
    if not offers:
        for o in DEFAULT_PERMANENT_OFFERS:
            doc = dict(o)
            doc["updatedAt"] = datetime.now(timezone.utc).isoformat()
            await permanent_offers_col.insert_one(doc)
        offers = await permanent_offers_col.find({}).sort("sortOrder", 1).to_list(length=20)
    else:
        existing_ids = {o.get("id") for o in offers}
        for o in DEFAULT_PERMANENT_OFFERS:
            if o["id"] not in existing_ids:
                doc = dict(o)
                doc["updatedAt"] = datetime.now(timezone.utc).isoformat()
                await permanent_offers_col.insert_one(doc)
        offers = await permanent_offers_col.find({}).sort("sortOrder", 1).to_list(length=20)
    return [_normalize_permanent_offer(o) for o in clean_mongo_docs(offers)]


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    try:
        # 1. Sections
        count = await sections_col.count_documents({})
        if count == 0:
            await sections_col.insert_many([dict(s) for s in DEFAULT_SECTIONS])

        # 2. Users auto-seeding if empty or missing admin
        admin_user = await users_col.find_one({"email": "admin@vedapavitra.com"})
        if not admin_user:
            for du in DEFAULT_USERS:
                existing = await users_col.find_one({"email": du["email"]})
                if not existing:
                    await users_col.insert_one(du.copy())

        # 3. Policies auto-seeding
        pol = await policies_col.find_one({"id": "store_policies"})
        if not pol:
            await policies_col.insert_one({"id": "store_policies", **DEFAULT_POLICIES})

        # 4. Products & Catalog auto-seeding if database is fresh/empty
        prod_count = await products_col.count_documents({})
        if prod_count == 0:
            try:
                from seed import seed_database
                seed_database()
            except Exception as se:
                print(f"Auto-seed attempt on fresh database: {se}")

        # 5. Permanent bundle offers auto-seeding
        await ensure_permanent_offers_seeded()
    except Exception as e:
        print(f"Startup init error: {e}")

    stop_event = asyncio.Event()
    digest_task = asyncio.create_task(weekly_digest_scheduler_loop(stop_event))
    try:
        yield
    finally:
        stop_event.set()
        digest_task.cancel()
        try:
            await digest_task
        except asyncio.CancelledError:
            pass

app.router.lifespan_context = lifespan



async def log_user_activity(user_id: str, email: str, action: str, description: str, metadata: Optional[Dict[str, Any]] = None):
    now = datetime.now(timezone.utc).isoformat()
    entry = {
        "id": f"act-{uuid.uuid4().hex[:8]}",
        "userId": user_id,
        "email": email,
        "action": action,
        "description": description,
        "metadata": metadata or {},
        "timestamp": now,
    }
    try:
        await activities_col.insert_one(entry)
        await users_col.update_one(
            {"id": user_id},
            {"$push": {"activities": {"$each": [entry], "$slice": -50}}}
        )
    except Exception as e:
        print(f"Activity logging error: {e}")


async def record_welcome_email(email: str, first_name: str):
    now = datetime.now(timezone.utc).isoformat()
    featured_products = [
        {
            "id": "prod-mysore-sandalwood",
            "title": "Royal Mysore Sandalwood Bambooless Incense",
            "price": "₹499",
            "image": "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80",
            "description": "100% Bambooless pure sandalwood paste with organic camphor flecks."
        },
        {
            "id": "prod-cow-ghee-havan-cups",
            "title": "Panchagavya Organic Cow Ghee Havan Cups (Pack of 12)",
            "price": "₹349",
            "image": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=600&q=80",
            "description": "Desi Gir cow dung & Vedic havan samagri. Mini yajna in 15 minutes."
        },
        {
            "id": "prod-kesar-chandan",
            "title": "Kashmiri Kesar Chandan Bambooless Incense",
            "price": "₹399",
            "image": "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=600&q=80",
            "description": "Saffron stigma and sacred sandalwood for divine morning puja."
        }
    ]
    email_entry = {
        "id": f"mail-{uuid.uuid4().hex[:8]}",
        "recipientEmail": email,
        "recipientName": first_name,
        "type": "WELCOME_EMAIL",
        "subject": "✦ Welcome to VedaPavitra - Your Sacred Devotional Journey Begins",
        "couponCode": "PAVITRA10",
        "discount": "10% off your first sacred ritual order",
        "featuredProducts": featured_products,
        "sentAt": now,
        "status": "DELIVERED",
    }
    try:
        await email_logs_col.insert_one(email_entry)
    except Exception as e:
        print(f"Email log error: {e}")
    return email_entry


_BLOCKED_EMAIL_DOMAINS = {
    "example.com", "example.org", "example.net", "test.com", "testing.com",
    "fake.com", "invalid.com", "localhost.com", "mailinator.com", "tempmail.com",
    "temp-mail.org", "yopmail.com", "10minutemail.com", "guerrillamail.com",
    "sharklasers.com", "trashmail.com", "throwawaymail.com",
}

_INDIAN_STATES_CANONICAL = {
    "andhra pradesh": "Andhra Pradesh",
    "arunachal pradesh": "Arunachal Pradesh",
    "assam": "Assam",
    "bihar": "Bihar",
    "chhattisgarh": "Chhattisgarh",
    "goa": "Goa",
    "gujarat": "Gujarat",
    "haryana": "Haryana",
    "himachal pradesh": "Himachal Pradesh",
    "jharkhand": "Jharkhand",
    "karnataka": "Karnataka",
    "kerala": "Kerala",
    "madhya pradesh": "Madhya Pradesh",
    "maharashtra": "Maharashtra",
    "manipur": "Manipur",
    "meghalaya": "Meghalaya",
    "mizoram": "Mizoram",
    "nagaland": "Nagaland",
    "odisha": "Odisha",
    "orissa": "Odisha",
    "punjab": "Punjab",
    "rajasthan": "Rajasthan",
    "sikkim": "Sikkim",
    "tamil nadu": "Tamil Nadu",
    "telangana": "Telangana",
    "tripura": "Tripura",
    "uttar pradesh": "Uttar Pradesh",
    "uttarakhand": "Uttarakhand",
    "uttaranchal": "Uttarakhand",
    "west bengal": "West Bengal",
    "delhi ncr": "Delhi NCR",
    "delhi": "Delhi NCR",
    "new delhi": "Delhi NCR",
    "nct of delhi": "Delhi NCR",
    "chandigarh": "Chandigarh",
    "jammu & kashmir": "Jammu & Kashmir",
    "jammu and kashmir": "Jammu & Kashmir",
    "ladakh": "Ladakh",
    "puducherry": "Puducherry",
    "pondicherry": "Puducherry",
    "andaman & nicobar islands": "Andaman & Nicobar Islands",
    "dadra & nagar haveli and daman & diu": "Dadra & Nagar Haveli and Daman & Diu",
    "lakshadweep": "Lakshadweep",
}

_PIN2_ALLOWED_STATES = {
    11: ["Delhi NCR"],
    12: ["Haryana", "Delhi NCR"],
    13: ["Haryana", "Chandigarh"],
    14: ["Punjab", "Chandigarh"],
    15: ["Punjab"],
    16: ["Punjab", "Chandigarh", "Himachal Pradesh"],
    17: ["Himachal Pradesh"],
    18: ["Jammu & Kashmir"],
    19: ["Jammu & Kashmir", "Ladakh"],
    20: ["Uttar Pradesh", "Delhi NCR"],
    21: ["Uttar Pradesh"],
    22: ["Uttar Pradesh"],
    23: ["Uttar Pradesh"],
    24: ["Uttar Pradesh", "Uttarakhand"],
    25: ["Uttar Pradesh", "Uttarakhand"],
    26: ["Uttar Pradesh", "Uttarakhand"],
    27: ["Uttar Pradesh"],
    28: ["Uttar Pradesh"],
    30: ["Rajasthan"],
    31: ["Rajasthan"],
    32: ["Rajasthan"],
    33: ["Rajasthan"],
    34: ["Rajasthan"],
    36: ["Gujarat"],
    37: ["Gujarat"],
    38: ["Gujarat"],
    39: ["Gujarat", "Dadra & Nagar Haveli and Daman & Diu"],
    40: ["Maharashtra", "Goa"],
    41: ["Maharashtra"],
    42: ["Maharashtra"],
    43: ["Maharashtra"],
    44: ["Maharashtra"],
    45: ["Madhya Pradesh"],
    46: ["Madhya Pradesh"],
    47: ["Madhya Pradesh"],
    48: ["Madhya Pradesh"],
    49: ["Chhattisgarh"],
    50: ["Telangana"],
    51: ["Andhra Pradesh"],
    52: ["Andhra Pradesh"],
    53: ["Andhra Pradesh"],
    56: ["Karnataka"],
    57: ["Karnataka"],
    58: ["Karnataka"],
    59: ["Karnataka"],
    60: ["Tamil Nadu", "Puducherry"],
    61: ["Tamil Nadu", "Puducherry"],
    62: ["Tamil Nadu"],
    63: ["Tamil Nadu"],
    64: ["Tamil Nadu"],
    67: ["Kerala", "Lakshadweep"],
    68: ["Kerala", "Lakshadweep"],
    69: ["Kerala"],
    70: ["West Bengal"],
    71: ["West Bengal"],
    72: ["West Bengal"],
    73: ["West Bengal", "Sikkim"],
    74: ["West Bengal", "Andaman & Nicobar Islands"],
    75: ["Odisha"],
    76: ["Odisha"],
    77: ["Odisha"],
    78: ["Assam"],
    79: ["Arunachal Pradesh", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Tripura"],
    80: ["Bihar"],
    81: ["Bihar", "Jharkhand"],
    82: ["Bihar", "Jharkhand"],
    83: ["Jharkhand"],
    84: ["Bihar"],
    85: ["Bihar"],
}

_PIN3_ALLOWED_STATES = {
    160: ["Chandigarh", "Punjab"],
    246: ["Uttarakhand"],
    248: ["Uttarakhand"],
    249: ["Uttarakhand", "Uttar Pradesh"],
    263: ["Uttarakhand"],
    403: ["Goa"],
    605: ["Puducherry", "Tamil Nadu"],
    682: ["Kerala", "Lakshadweep"],
    737: ["Sikkim"],
    744: ["Andaman & Nicobar Islands"],
}

_DUMMY_PINS = {
    "123456", "654321", "100000", "200000", "111111", "222222", "333333",
    "444444", "555555", "666666", "777777", "888888",
}


def _validate_perfect_email(raw_email: Any, required: bool = True) -> str:
    email = str(raw_email or "").strip().lower()
    if not email:
        if required:
            raise HTTPException(status_code=400, detail="A valid email address is required.")
        return ""
    if len(email) > 254 or any(c.isspace() for c in email) or email.count("@") != 1:
        raise HTTPException(status_code=400, detail="Enter a complete, valid email address (e.g. name@domain.com).")
    local, domain = email.split("@", 1)
    if not re.match(r"^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$", local) or ".." in local:
        raise HTTPException(status_code=400, detail="Email username format is invalid.")
    if ".." in domain or "." not in domain or len(domain) < 3 or len(domain) > 253:
        raise HTTPException(status_code=400, detail="Email domain format is invalid.")
    labels = domain.split(".")
    tld = labels[-1]
    if not re.match(r"^[a-z]{2,24}$", tld):
        raise HTTPException(status_code=400, detail="Email must end with a valid domain extension (e.g. .com, .in).")
    for lbl in labels:
        if not re.match(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$", lbl):
            raise HTTPException(status_code=400, detail="Email domain contains invalid characters.")
    if domain in _BLOCKED_EMAIL_DOMAINS:
        raise HTTPException(status_code=400, detail="Disposable or placeholder email domains are not allowed.")
    return email


def _validate_indian_phone(raw_phone: Any, required: bool = True) -> tuple[str, str]:
    digits = re.sub(r"\D", "", str(raw_phone or ""))
    if len(digits) > 10 and digits.startswith("91"):
        digits = digits[-10:]
    elif len(digits) > 10 and digits.startswith("0"):
        digits = digits[-10:]
    if not digits:
        if required:
            raise HTTPException(status_code=400, detail="A valid 10-digit mobile number is required.")
        return "", ""
    if not re.match(r"^[6-9]\d{9}$", digits) or len(set(digits)) == 1 or digits in ("1234567890", "0123456789"):
        raise HTTPException(
            status_code=400,
            detail="Please enter an authentic 10-digit Indian mobile number starting with 6, 7, 8, or 9.",
        )
    return f"+91 {digits}", digits


def _normalize_indian_state(raw_state: Any) -> str:
    key = str(raw_state or "").strip().lower()
    if key in _INDIAN_STATES_CANONICAL:
        return _INDIAN_STATES_CANONICAL[key]
    for k, canonical in _INDIAN_STATES_CANONICAL.items():
        if k in key and len(k) > 4:
            return canonical
    return ""


def _validate_indian_pincode(raw_pin: Any, raw_state: Any = "") -> str:
    pin = re.sub(r"\D", "", str(raw_pin or ""))
    if not re.match(r"^[1-8]\d{5}$", pin) or len(set(pin)) == 1 or pin in _DUMMY_PINS:
        raise HTTPException(
            status_code=400,
            detail="Enter a valid 6-digit Indian PIN code (6 digits starting with 1–8).",
        )
    p3 = int(pin[:3])
    p2 = int(pin[:2])
    allowed_states = _PIN3_ALLOWED_STATES.get(p3) or _PIN2_ALLOWED_STATES.get(p2)
    if not allowed_states:
        raise HTTPException(status_code=400, detail=f"PIN code {pin} is not a recognized Indian postal region.")
    norm_state = _normalize_indian_state(raw_state)
    if norm_state and norm_state not in allowed_states:
        raise HTTPException(
            status_code=400,
            detail=f"PIN code {pin} belongs to {' / '.join(allowed_states)}, which does not match selected state ({norm_state}).",
        )
    return pin


def _validate_shipping_address(addr: Dict[str, Any], fallback_phone: str = "") -> Dict[str, Any]:
    if not isinstance(addr, dict):
        raise HTTPException(status_code=400, detail="Complete shipping address details are required.")
    full_name = str(addr.get("fullName") or "").strip()
    name_letters = len(re.findall(r"[A-Za-z]", full_name))
    if len(full_name) < 2 or name_letters < 2 or not re.match(r"^[A-Za-z\s.'-]+$", full_name):
        raise HTTPException(status_code=400, detail="Enter recipient full name (letters only, minimum 2 characters).")

    formatted_phone, phone_digits = _validate_indian_phone(addr.get("phone") or fallback_phone, required=True)
    street1 = str(addr.get("streetLine1") or addr.get("addressLine1") or "").strip()
    street2 = str(addr.get("streetLine2") or addr.get("addressLine2") or "").strip()
    street_letters = len(re.findall(r"[A-Za-z]", street1))
    unique_chars = len(set(re.sub(r"\s+", "", street1.lower())))
    if len(street1) < 6 or street_letters < 3 or unique_chars < 3:
        raise HTTPException(
            status_code=400,
            detail="Enter a complete street / house / flat address (minimum 6 characters).",
        )
    if len(street2) > 120:
        raise HTTPException(status_code=400, detail="Address line 2 / landmark must be under 120 characters.")

    city = str(addr.get("city") or "").strip()
    city_letters = len(re.findall(r"[A-Za-z]", city))
    if len(city) < 2 or city_letters < 2 or not re.match(r"^[A-Za-z][A-Za-z\s.&'-]{1,59}$", city):
        raise HTTPException(status_code=400, detail="Enter a valid city or district name (letters only).")

    state = _normalize_indian_state(addr.get("state"))
    if not state:
        raise HTTPException(status_code=400, detail="Please select a valid Indian state or union territory.")

    pin = _validate_indian_pincode(addr.get("postalCode") or addr.get("pincode"), state)
    return {
        "fullName": full_name,
        "phone": formatted_phone,
        "phoneDigits": phone_digits,
        "streetLine1": street1,
        "streetLine2": street2,
        "city": city,
        "state": state,
        "postalCode": pin,
        "country": "IN",
    }


def _extract_optional_auth_payload(request: Request) -> Optional[Dict[str, Any]]:
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
    if not token:
        return None
    return get_authenticated_user_from_token(token)


def _normalize_phone_fields(raw_phone: str) -> tuple[str, str]:
    cleaned = str(raw_phone or "").strip()
    digits = re.sub(r"\D", "", cleaned)
    if digits.startswith("91") and len(digits) > 10:
        digits = digits[-10:]
    if len(digits) == 10:
        return f"+91 {digits}", digits
    return cleaned, digits


def _extract_client_device(request: Request) -> tuple[str, str, str]:
    ua = request.headers.get("user-agent", "Unknown Browser")
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "127.0.0.1")
    )
    os_name = (
        "Windows" if "Windows" in ua
        else ("macOS" if "Mac" in ua
        else ("Android" if "Android" in ua
        else ("iOS" if ("iPhone" in ua or "iPad" in ua) else "Linux")))
    )
    browser_name = (
        "Edge" if "Edg" in ua
        else ("Chrome" if "Chrome" in ua
        else ("Safari" if "Safari" in ua
        else ("Firefox" if "Firefox" in ua else "Browser")))
    )
    device_type = "Mobile" if ("Mobile" in ua or "Android" in ua or "iPhone" in ua) else "Desktop"
    return ua, client_ip, f"{browser_name} on {os_name} ({device_type})"


def _build_phone_order_clauses(phone: str, phone_digits: str) -> list[dict]:
    clauses: list[dict] = []
    if phone_digits and len(phone_digits) >= 10:
        tail = re.escape(phone_digits[-10:])
        regex = re.compile(f"{tail}$")
        clauses.extend([
            {"shippingAddress.phone": {"$regex": regex}},
            {"guestPhone": {"$regex": regex}},
            {"phone": {"$regex": regex}},
        ])
    elif phone:
        clauses.extend([
            {"shippingAddress.phone": phone},
            {"guestPhone": phone},
            {"phone": phone},
        ])
    return clauses


@app.post("/api/auth/register")
async def register_user(request: Request, response: Response, payload: Dict[str, Any] = Body(...)):
    _, client_ip, device_str = _extract_client_device(request)
    _enforce_rate_limit(f"register:{client_ip}", max_requests=10, window_seconds=300)

    first_name = (payload.get("firstName") or "").strip()
    last_name = (payload.get("lastName") or "").strip()
    email = _validate_perfect_email(payload.get("email"), required=True)
    raw_phone = (payload.get("phone") or "").strip()
    phone, phone_digits = _validate_indian_phone(raw_phone, required=bool(raw_phone))
    password = payload.get("password") or ""

    if not first_name or len(first_name) < 2 or not password:
        raise HTTPException(status_code=400, detail="Valid first name and password are required")

    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters long")

    existing = await users_col.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please log in.")

    salt = bcrypt.gensalt(10)
    password_hash = bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

    user_id = f"user-{uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()
    ua, client_ip, device_str = _extract_client_device(request)
    new_user = {
        "id": user_id,
        "email": email,
        "passwordHash": password_hash,
        "firstName": first_name,
        "lastName": last_name,
        "phone": phone,
        "phoneDigits": phone_digits,
        "registrationMethod": "EMAIL",
        "role": "CUSTOMER",
        "status": "ACTIVE",
        "lastDevice": device_str,
        "lastLoginIp": client_ip,
        "userAgent": ua,
        "isEmailVerified": True,
        "shippingAddress": {
            "fullName": f"{first_name} {last_name}".strip(),
            "phone": phone,
            "streetLine1": "",
            "streetLine2": "",
            "city": "",
            "state": "Uttar Pradesh",
            "postalCode": "",
        },
        "orders": [],
        "activities": [],
        "createdAt": now,
        "updatedAt": now,
        "lastLoginAt": now,
    }

    await users_col.insert_one(new_user)
    token = create_jwt_token(new_user)

    # Dispatch/Record Welcome Email with specific products
    await record_welcome_email(email, first_name)

    # Log registration activity
    await log_user_activity(user_id, email, "ACCOUNT_REGISTERED", f"Account registered for {first_name} {last_name}")

    set_session_cookie(response, request, token)

    safe_user = {
        "id": user_id,
        "email": email,
        "firstName": first_name,
        "lastName": last_name,
        "phone": phone,
        "role": "CUSTOMER",
        "shippingAddress": new_user["shippingAddress"],
    }

    return {
        "success": True,
        "message": "Account created successfully. A sacred welcome message with recommended products has been sent to your email!",
        "user": safe_user,
        "token": token,
    }


@app.post("/api/auth/login")
async def login_user(request: Request, response: Response, payload: Dict[str, Any] = Body(...)):
    _, req_ip, _ = _extract_client_device(request)
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""

    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required")

    _enforce_rate_limit(f"login:{req_ip}:{email}", max_requests=10, window_seconds=300)

    user = await users_col.find_one({"email": email})
    if not user:
        for du in DEFAULT_USERS:
            if du["email"] == email:
                await users_col.insert_one(du.copy())
                user = await users_col.find_one({"email": email})
                break

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Account not found with this email. Please register first to log in."
        )

    # Check account status
    if user.get("status") in ("SUSPENDED", "BLOCKED"):
        raise HTTPException(
            status_code=403,
            detail=f"This account has been {user.get('status').lower()} by the administrator. Please contact care@vedapavitra.com for support."
        )

    is_valid = False
    pwd_hash = user.get("passwordHash")
    if pwd_hash:
        try:
            is_valid = bcrypt.checkpw(password.encode("utf-8"), pwd_hash.encode("utf-8"))
        except Exception:
            is_valid = False

    if not is_valid:
        raise HTTPException(status_code=401, detail="Incorrect password. Please verify your credentials or reset your password.")

    now = datetime.now(timezone.utc).isoformat()
    ua = request.headers.get("user-agent", "Mozilla/5.0")
    client_ip = request.headers.get("x-forwarded-for") or (request.client.host if request.client else "127.0.0.1")
    if "," in client_ip:
        client_ip = client_ip.split(",")[0].strip()

    device_str = "Chrome on Windows (Desktop)"
    if "iPhone" in ua:
        device_str = "Safari on iPhone (Mobile iOS)"
    elif "Android" in ua:
        device_str = "Chrome on Android (Mobile)"
    elif "Macintosh" in ua or "Mac OS" in ua:
        device_str = "Safari on macOS (Desktop)"
    elif "Linux" in ua:
        device_str = "Firefox on Linux (Desktop)"

    await users_col.update_one(
        {"id": user["id"]},
        {"$set": {
            "lastLoginAt": now,
            "lastLoginIp": client_ip,
            "lastDevice": device_str,
            "userAgent": ua,
            "status": user.get("status", "ACTIVE")
        }}
    )
    await log_user_activity(user["id"], user["email"], "USER_LOGIN", f"Devotee logged in from {device_str} (IP: {client_ip})")

    token = create_jwt_token(user)

    set_session_cookie(response, request, token)

    safe_user = {
        "id": user.get("id"),
        "email": user.get("email"),
        "firstName": user.get("firstName"),
        "lastName": user.get("lastName"),
        "phone": user.get("phone"),
        "role": user.get("role", "CUSTOMER"),
        "shippingAddress": user.get("shippingAddress"),
    }

    return {
        "success": True,
        "message": "Login successful",
        "user": safe_user,
        "token": token,
    }


@app.post("/api/auth/phone")
async def phone_login_or_register(request: Request, response: Response, payload: Dict[str, Any] = Body(...)):
    ua, client_ip, device_str = _extract_client_device(request)
    _enforce_rate_limit(f"phone:{client_ip}", max_requests=15, window_seconds=300)

    formatted_phone, digits = _validate_indian_phone(payload.get("phone"), required=True)
    phone_regex = re.compile(f"{re.escape(digits)}$")
    user = await users_col.find_one({
        "$or": [
            {"phone": digits},
            {"phone": formatted_phone},
            {"phone": f"+91{digits}"},
            {"phone": {"$regex": phone_regex}},
            {"shippingAddress.phone": {"$regex": phone_regex}},
        ]
    })

    now = datetime.now(timezone.utc).isoformat()
    notify_offers = bool(payload.get("notifyOffers", True))

    if user:
        if user.get("role") in ("ADMIN", "SUPER_ADMIN"):
            raise HTTPException(
                status_code=403,
                detail="Administrator accounts must sign in using email and password.",
            )
        if user.get("status") in ("SUSPENDED", "BLOCKED"):
            raise HTTPException(
                status_code=403,
                detail=f"This account has been {user.get('status').lower()} by the administrator.",
            )
        user_phone = user.get("phone") or formatted_phone
        await users_col.update_one(
            {"id": user["id"]},
            {
                "$set": {
                    "phone": user_phone,
                    "phoneDigits": digits,
                    "lastLoginAt": now,
                    "notifyOffers": notify_offers,
                    "lastDevice": device_str,
                    "lastLoginIp": client_ip,
                    "userAgent": ua,
                }
            },
        )
        await log_user_activity(user["id"], user.get("email") or formatted_phone, "USER_LOGIN", f"Signed in via mobile {formatted_phone}")
        token = create_jwt_token(user)
        set_session_cookie(response, request, token)
        return {
            "success": True,
            "message": "Signed in successfully",
            "user": {
                "id": user.get("id"),
                "email": user.get("email") or "",
                "firstName": user.get("firstName"),
                "lastName": user.get("lastName"),
                "phone": user_phone,
                "role": user.get("role", "CUSTOMER"),
                "shippingAddress": user.get("shippingAddress"),
            },
            "token": token,
        }

    # New phone number: check if profile details are provided
    first_name = (payload.get("firstName") or "").strip()
    email = (payload.get("email") or "").strip().lower()

    if not first_name and not payload.get("quickCreate"):
        return {
            "success": True,
            "needsProfile": True,
            "phone": digits,
            "message": "Complete your quick profile to finish creating your account.",
        }

    if not first_name:
        first_name = "Devotee"

    raw_email = (payload.get("email") or "").strip()
    valid_email = _validate_perfect_email(raw_email, required=False)

    # If email already exists, link phone to customer account (never link admin accounts unverified)
    existing_email_user = await users_col.find_one({"email": valid_email}) if valid_email else None
    if existing_email_user:
        if existing_email_user.get("role") in ("ADMIN", "SUPER_ADMIN"):
            raise HTTPException(
                status_code=403,
                detail="This email belongs to an administrator account. Sign in with email and password.",
            )
        await users_col.update_one(
            {"id": existing_email_user["id"]},
            {
                "$set": {
                    "phone": formatted_phone,
                    "phoneDigits": digits,
                    "lastLoginAt": now,
                    "lastDevice": device_str,
                    "lastLoginIp": client_ip,
                    "userAgent": ua,
                }
            },
        )
        await log_user_activity(existing_email_user["id"], valid_email, "MOBILE_LINKED", f"Mobile {formatted_phone} linked to account")
        token = create_jwt_token(existing_email_user)
        set_session_cookie(response, request, token)
        return {
            "success": True,
            "message": "Mobile linked and signed in successfully!",
            "user": {
                "id": existing_email_user.get("id"),
                "email": existing_email_user.get("email"),
                "firstName": existing_email_user.get("firstName"),
                "lastName": existing_email_user.get("lastName"),
                "phone": formatted_phone,
                "role": existing_email_user.get("role", "CUSTOMER"),
                "shippingAddress": existing_email_user.get("shippingAddress"),
            },
            "token": token,
        }

    user_id = f"user-{uuid.uuid4().hex[:8]}"
    new_user = {
        "id": user_id,
        "email": valid_email,
        "firstName": first_name,
        "lastName": (payload.get("lastName") or "").strip(),
        "phone": formatted_phone,
        "phoneDigits": digits,
        "registrationMethod": "MOBILE",
        "role": "CUSTOMER",
        "status": "ACTIVE",
        "notifyOffers": notify_offers,
        "lastDevice": device_str,
        "lastLoginIp": client_ip,
        "userAgent": ua,
        "isEmailVerified": bool(valid_email),
        "shippingAddress": {
            "fullName": first_name,
            "phone": formatted_phone,
            "streetLine1": "",
            "streetLine2": "",
            "city": "",
            "state": "Uttar Pradesh",
            "postalCode": "",
        },
        "orders": [],
        "activities": [],
        "createdAt": now,
        "updatedAt": now,
        "lastLoginAt": now,
    }
    await users_col.insert_one(new_user)
    await log_user_activity(user_id, valid_email or formatted_phone, "ACCOUNT_REGISTERED", f"Account created via mobile {formatted_phone}")

    if notify_offers and valid_email:
        existing_sub = await newsletter_col.find_one({"email": valid_email})
        if not existing_sub:
            sub_token = uuid.uuid4().hex
            await newsletter_col.insert_one({
                "id": f"sub-{uuid.uuid4().hex[:8]}",
                "email": valid_email,
                "status": "ACTIVE",
                "frequency": "weekly",
                "unsubscribeToken": sub_token,
                "subscribedAt": now,
                "lastDigestSentAt": None,
            })
            asyncio.create_task(send_community_welcome_email(valid_email, sub_token))

    token = create_jwt_token(new_user)
    set_session_cookie(response, request, token)

    return {
        "success": True,
        "isNewUser": True,
        "message": f"Welcome, {first_name}! Your account is ready.",
        "user": {
            "id": user_id,
            "email": valid_email,
            "firstName": first_name,
            "lastName": new_user["lastName"],
            "phone": formatted_phone,
            "role": "CUSTOMER",
            "shippingAddress": new_user["shippingAddress"],
        },
        "token": token,
    }


@app.get("/api/auth/me")
async def get_current_user(request: Request):
    try:
        token = request.cookies.get("vedapavitra_session")
        if not token:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                token = auth_header[7:].strip()

        if not token:
            return {"success": False, "authenticated": False, "user": None}

        payload = get_authenticated_user_from_token(token)
        if not payload:
            return {"success": False, "authenticated": False, "user": None}

        user = await users_col.find_one({"$or": [{"id": payload.get("id")}, {"email": payload.get("email")}]})
        if not user:
            return {"success": False, "authenticated": False, "user": None}

        # Fetch user's orders safely
        user_orders = []
        try:
            user_orders_cursor = orders_col.find({
                "$or": [{"userId": user.get("id")}, {"customerEmail": user.get("email")}]
            }).sort("createdAt", -1).limit(20)
            user_orders = await user_orders_cursor.to_list(length=20)
        except Exception as oe:
            print(f"Error fetching user orders: {oe}")

        shipping_addr = user.get("shippingAddress") or {
            "fullName": f"{user.get('firstName', '')} {user.get('lastName', '')}".strip() or "Devotee",
            "phone": user.get("phone", ""),
            "streetLine1": "",
            "streetLine2": "",
            "city": "",
            "state": "Uttar Pradesh",
            "postalCode": "",
        }

        safe_user = {
            "id": user.get("id"),
            "email": user.get("email"),
            "firstName": user.get("firstName", ""),
            "lastName": user.get("lastName", ""),
            "phone": user.get("phone", ""),
            "avatar": user.get("avatar") or user.get("profilePhoto") or "",
            "role": user.get("role", "CUSTOMER"),
            "shippingAddress": shipping_addr,
            "orders": clean_mongo_docs(user_orders) if user_orders else [],
            "activities": user.get("activities", []),
        }

        return {"success": True, "authenticated": True, "user": clean_mongo_doc(safe_user)}
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"success": False, "authenticated": False, "error": str(e), "user": None}


@app.post("/api/auth/logout")
async def logout_user(request: Request, response: Response):
    clear_session_cookie(response, request)
    return {"success": True, "message": "Logged out successfully"}


# ==============================================================================
# Forgot & Reset Password API (With 6-Digit Email Verification Code)
# ==============================================================================
@app.post("/api/auth/forgot-password")
async def forgot_password(request: Request, payload: Dict[str, Any] = Body(...)):
    try:
        _, req_ip, _ = _extract_client_device(request)
        email = _validate_perfect_email(payload.get("email"), required=True)
        _enforce_rate_limit(f"forgot:{req_ip}:{email}", max_requests=5, window_seconds=300)

        user = await users_col.find_one({"email": email})
        if not user:
            raise HTTPException(
                status_code=404,
                detail="No account exists with this email address. Please create a new account or check for typos."
            )

        import secrets
        code = f"{secrets.randbelow(900000) + 100000}"
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(minutes=15)).isoformat()

        # Save to reset_codes_col
        await reset_codes_col.delete_many({"email": email})
        await reset_codes_col.insert_one({
            "email": email,
            "code": code,
            "attempts": 0,
            "expiresAt": expires_at,
            "createdAt": now.isoformat(),
        })

        # Log email dispatch in email_logs_col
        await email_logs_col.insert_one({
            "id": f"mail-{uuid.uuid4().hex[:8]}",
            "recipientEmail": email,
            "type": "PASSWORD_RESET_CODE",
            "subject": f"✦ Your VedaPavitra Password Reset Code: {code}",
            "code": code,
            "expiresAt": expires_at,
            "sentAt": now.isoformat(),
            "status": "DELIVERED",
        })

        await log_user_activity(user.get("id", str(user.get("_id", "unknown"))), email, "PASSWORD_RESET_REQUESTED", f"Reset code {code} dispatched to email")

        return {
            "success": True,
            "message": f"A 6-digit verification code has been dispatched to {email}. Please check your inbox and spam folder.",
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in forgot-password: {e}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")


@app.post("/api/auth/reset-password")
async def reset_password(request: Request, payload: Dict[str, Any] = Body(...)):
    try:
        _, req_ip, _ = _extract_client_device(request)
        email = _validate_perfect_email(payload.get("email"), required=True)
        code = (payload.get("code") or "").strip()
        new_password = payload.get("newPassword") or ""

        _enforce_rate_limit(f"reset:{req_ip}:{email}", max_requests=10, window_seconds=300)

        if not code or not new_password:
            raise HTTPException(status_code=400, detail="Email, verification code, and new password are required")

        if len(new_password) < 6:
            raise HTTPException(status_code=400, detail="New password must be at least 6 characters long")

        active_rec = await reset_codes_col.find_one({"email": email})
        if not active_rec:
            raise HTTPException(status_code=400, detail="Invalid or expired verification code. Please request a new code.")

        if active_rec.get("code") != code:
            attempts = int(active_rec.get("attempts") or 0) + 1
            if attempts >= 5:
                await reset_codes_col.delete_many({"email": email})
                raise HTTPException(status_code=400, detail="Too many failed attempts. Please request a new verification code.")
            await reset_codes_col.update_one({"_id": active_rec["_id"]}, {"$set": {"attempts": attempts}})
            raise HTTPException(status_code=400, detail="Invalid verification code. Please check and try again.")

        record = active_rec

        expires_at = datetime.fromisoformat(record["expiresAt"])
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_at:
            raise HTTPException(status_code=400, detail="Verification code has expired. Please request a new code.")

        user = await users_col.find_one({"email": email})
        if not user:
            raise HTTPException(status_code=404, detail="User not found")

        salt = bcrypt.gensalt(10)
        password_hash = bcrypt.hashpw(new_password.encode("utf-8"), salt).decode("utf-8")
        now = datetime.now(timezone.utc).isoformat()

        await users_col.update_one(
            {"email": email},
            {"$set": {
                "passwordHash": password_hash,
                "updatedAt": now,
            }, "$unset": {"password": ""}}
        )

        # Clean up used code
        await reset_codes_col.delete_many({"email": email})

        await log_user_activity(user.get("id", str(user.get("_id", "unknown"))), email, "PASSWORD_RESET_COMPLETED", "Password was successfully reset")

        return {
            "success": True,
            "message": "Your password has been reset successfully. You can now log in with your new password.",
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in reset-password: {e}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")


# ==============================================================================
# Devotee Profile & Shipping Address Management
# ==============================================================================
@app.get("/api/account/address")
async def get_user_address(request: Request):
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    payload = get_authenticated_user_from_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid session token")

    user = await users_col.find_one({"id": payload.get("id")})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    address = user.get("shippingAddress") or {
        "fullName": f"{user.get('firstName', '')} {user.get('lastName', '')}".strip(),
        "phone": user.get("phone", ""),
        "streetLine1": "",
        "streetLine2": "",
        "city": "",
        "state": "Uttar Pradesh",
        "postalCode": "",
    }
    return {"success": True, "shippingAddress": address}


@app.put("/api/account/address")
async def update_user_address(request: Request, payload: Dict[str, Any] = Body(...)):
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:]

    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    auth_payload = get_authenticated_user_from_token(token)
    if not auth_payload:
        raise HTTPException(status_code=401, detail="Invalid session token")

    user = await users_col.find_one({"id": auth_payload.get("id")})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    now = datetime.now(timezone.utc).isoformat()
    new_address = _validate_shipping_address(payload, fallback_phone=user.get("phone") or "")

    await users_col.update_one(
        {"id": user["id"]},
        {"$set": {"shippingAddress": new_address, "updatedAt": now}}
    )

    await log_user_activity(
        user["id"],
        user["email"],
        "SHIPPING_ADDRESS_UPDATED",
        f"Shipping address updated to {new_address['city']}, {new_address['state']} ({new_address['postalCode']})"
    )

    return {
        "success": True,
        "message": "Shipping address updated successfully in your devotee profile.",
        "shippingAddress": new_address,
    }


# ==============================================================================
# Admin Users, Passwords & Devotee Activities Audit API
# ==============================================================================
@app.get("/api/admin/users")
async def get_admin_users(limit: int = 100, admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = users_col.find({}).sort("createdAt", -1).limit(limit)
    users = await cursor.to_list(length=limit)
    
    clean_users = []
    for u in users:
        raw_phone = u.get("phone") or (u.get("shippingAddress") or {}).get("phone") or ""
        norm_phone, norm_digits = _normalize_phone_fields(raw_phone)
        order_or = [{"userId": u.get("id")}]
        if u.get("email"):
            order_or.append({"customerEmail": u.get("email")})
        order_or.extend(_build_phone_order_clauses(norm_phone, norm_digits))

        u_orders_count = await orders_col.count_documents({"$or": order_or})
        clean_u = clean_mongo_doc(u)
        clean_u["phone"] = norm_phone
        clean_u["phoneDigits"] = u.get("phoneDigits") or norm_digits
        clean_u["registrationMethod"] = clean_u.get("registrationMethod") or (
            "MOBILE" if (not clean_u.get("email") or str(clean_u.get("email", "")).endswith("@mobile.vedapavitra.com")) else "EMAIL"
        )
        clean_u["ordersCount"] = u_orders_count
        clean_u["status"] = clean_u.get("status", "ACTIVE")
        clean_u["role"] = clean_u.get("role", "CUSTOMER")
        clean_u["lastDevice"] = clean_u.get("lastDevice", "Chrome 124 on Windows 11 (Desktop)")
        clean_u["lastLoginIp"] = clean_u.get("lastLoginIp", "127.0.0.1 (Localhost)")
        clean_users.append(clean_u)

    return {"success": True, "users": clean_users, "total": len(clean_users)}


@app.get("/api/admin/users/{user_id}/details")
async def get_admin_user_details(user_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    user = await users_col.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    raw_phone = user.get("phone") or (user.get("shippingAddress") or {}).get("phone") or ""
    norm_phone, norm_digits = _normalize_phone_fields(raw_phone)

    order_or = [{"userId": user_id}]
    if user.get("email"):
        order_or.append({"customerEmail": user.get("email")})
    order_or.extend(_build_phone_order_clauses(norm_phone, norm_digits))

    orders_cursor = orders_col.find({"$or": order_or}).sort("createdAt", -1)
    orders = await orders_cursor.to_list(length=100)

    activity_or = [{"userId": user_id}]
    if user.get("email"):
        activity_or.append({"email": user.get("email")})
    if norm_phone:
        activity_or.append({"email": norm_phone})
    if norm_digits and norm_digits != norm_phone:
        activity_or.append({"email": norm_digits})

    activities_cursor = activities_col.find({"$or": activity_or}).sort("timestamp", -1).limit(100)
    activities = await activities_cursor.to_list(length=100)

    clean_u = clean_mongo_doc(user)
    clean_u["phone"] = norm_phone
    clean_u["phoneDigits"] = user.get("phoneDigits") or norm_digits
    clean_u["registrationMethod"] = clean_u.get("registrationMethod") or (
        "MOBILE" if (not clean_u.get("email") or str(clean_u.get("email", "")).endswith("@mobile.vedapavitra.com")) else "EMAIL"
    )
    if "lastDevice" not in clean_u:
        clean_u["lastDevice"] = "Chrome 124 on Windows 11 (Desktop)"
    if "lastLoginIp" not in clean_u:
        clean_u["lastLoginIp"] = "127.0.0.1 (Localhost)"
    if "status" not in clean_u:
        clean_u["status"] = "ACTIVE"

    return {
        "success": True,
        "user": clean_u,
        "orders": clean_mongo_docs(orders),
        "activities": clean_mongo_docs(activities),
    }


@app.patch("/api/admin/users/{user_id}/status")
async def update_user_status(user_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_status = payload.get("status", "ACTIVE")
    res = await users_col.update_one({"id": user_id}, {"$set": {"status": new_status, "updatedAt": datetime.now(timezone.utc).isoformat()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    await log_user_activity(user_id, "", "STATUS_UPDATED", f"Account status set to {new_status} by admin")
    return {"success": True, "message": f"Devotee status updated to {new_status}"}


@app.patch("/api/admin/users/{user_id}/role")
async def update_user_role(user_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_role = (payload.get("role") or "CUSTOMER").strip().upper()
    if new_role not in ("CUSTOMER", "ADMIN", "SUPER_ADMIN"):
        raise HTTPException(status_code=400, detail="Invalid role specified")

    target_user = await users_col.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")

    # Require explicit administrator password verification before granting Admin / Super Admin role
    if new_role in ("ADMIN", "SUPER_ADMIN"):
        admin_password = (payload.get("adminPassword") or "").strip()
        if not admin_password:
            raise HTTPException(
                status_code=400,
                detail="Administrator password is required to make any user a Store Admin.",
            )

        acting_admin = None
        if admin.get("id"):
            acting_admin = await users_col.find_one({"id": admin["id"]})
        if not acting_admin and admin.get("email"):
            acting_admin = await users_col.find_one({"email": admin["email"]})
        if not acting_admin:
            acting_admin = await users_col.find_one(
                {"$or": [{"role": "SUPER_ADMIN"}, {"email": "admin@vedapavitra.com"}]}
            )

        password_ok = False
        env_master_pwd = os.getenv("ADMIN_PROMOTION_PASSWORD", "").strip()
        if env_master_pwd and admin_password == env_master_pwd:
            password_ok = True

        if not password_ok and acting_admin:
            pwd_hash = acting_admin.get("passwordHash")
            if pwd_hash:
                try:
                    password_ok = bcrypt.checkpw(admin_password.encode("utf-8"), pwd_hash.encode("utf-8"))
                except Exception:
                    password_ok = False

        # Also check primary SUPER_ADMIN account in case current session is another admin/dev token
        if not password_ok:
            super_admin = await users_col.find_one({"email": "admin@vedapavitra.com"})
            if super_admin:
                sa_hash = super_admin.get("passwordHash")
                if sa_hash:
                    try:
                        password_ok = bcrypt.checkpw(admin_password.encode("utf-8"), sa_hash.encode("utf-8"))
                    except Exception:
                        password_ok = False

        if not password_ok:
            raise HTTPException(
                status_code=403,
                detail="Incorrect administrator password. Admin privilege grant denied.",
            )

    if target_user.get("email") == "admin@vedapavitra.com" and new_role == "CUSTOMER":
        raise HTTPException(status_code=400, detail="Primary Store Administrator account cannot be demoted.")

    await users_col.update_one(
        {"id": user_id},
        {"$set": {"role": new_role, "updatedAt": datetime.now(timezone.utc).isoformat()}},
    )
    await log_user_activity(user_id, target_user.get("email", ""), "ROLE_UPDATED", f"Devotee role updated to {new_role}")
    return {"success": True, "message": f"Devotee role updated to {new_role}"}


@app.post("/api/admin/users/{user_id}/reset-password")
async def admin_reset_user_password(user_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_password = payload.get("newPassword", "vedic123").strip()
    if len(new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    salt = bcrypt.gensalt(10)
    pwd_hash = bcrypt.hashpw(new_password.encode("utf-8"), salt).decode("utf-8")
    res = await users_col.update_one(
        {"id": user_id},
        {"$set": {"passwordHash": pwd_hash, "updatedAt": datetime.now(timezone.utc).isoformat()}, "$unset": {"password": ""}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    await log_user_activity(user_id, "", "PASSWORD_RESET_ADMIN", "Password securely reset by Store Administrator")
    return {"success": True, "message": "Devotee password successfully updated"}


@app.delete("/api/admin/users/{user_id}")
async def delete_user(user_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await users_col.delete_one({"id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"success": True, "message": "Devotee account permanently removed"}



# ==============================================================================
# Products API
# ==============================================================================
DEFAULT_CATEGORIES = [
    {
        "id": "cat-incense",
        "slug": "bambooless-incense-sticks",
        "name": "Bambooless Incense Sticks",
        "imageUrl": "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80",
        "description": "100% charcoal-free herbal agarbatti crafted without bamboo.",
    },
    {
        "id": "cat-havan",
        "slug": "organic-havan-cups",
        "name": "Organic Havan Cups",
        "imageUrl": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80",
        "description": "Desi cow dung & A2 bilona ghee cups for daily grah shuddhi.",
    },
    {
        "id": "cat-dhoop",
        "slug": "charcoal-free-dhoop-cones",
        "name": "Charcoal-Free Dhoop Cones",
        "imageUrl": "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=800&q=80",
        "description": "Slow-burning pure resin cones with zero harsh soot.",
    },
    {
        "id": "cat-attar",
        "slug": "alcohol-free-attar-sprays",
        "name": "Alcohol-Free Attar Sprays",
        "imageUrl": "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=800&q=80",
        "description": "Hydro-distilled botanical floral mists for daily puja.",
    },
    {
        "id": "cat-combos",
        "slug": "curated-puja-combos",
        "name": "Curated Combos & Gift Sets",
        "imageUrl": "https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=800&q=80",
        "description": "Thoughtfully curated Vedic kits for worship and gifting.",
    },
]


@app.get("/api/categories")
async def get_categories():
    cols = await collections_col.find({}).to_list(length=100)
    merged = {c["id"]: dict(c) for c in DEFAULT_CATEGORIES}
    slug_to_id = {c["slug"]: c["id"] for c in DEFAULT_CATEGORIES}

    for col in cols:
        cid = col.get("id")
        cslug = col.get("slug")
        cname = col.get("title") or col.get("name")
        if cid in merged or cslug in slug_to_id:
            continue
        if cid and cname and cslug != "bestsellers":
            merged[cid] = {
                "id": cid,
                "slug": cslug or cid,
                "name": cname,
                "imageUrl": col.get("imageUrl") or "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=800&q=80",
                "description": col.get("description") or "Pure handcrafted Vedic formulation.",
                "isCollection": True,
            }

    return {"success": True, "categories": list(merged.values())}


@app.get("/api/admin/categories")
async def get_admin_categories(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_categories()


@app.get("/api/admin/inventory/summary")
async def get_inventory_summary(admin: Dict[str, Any] = Depends(require_admin_user)):
    cats_resp = await get_categories()
    categories = cats_resp["categories"]
    all_products = await products_col.find({}).to_list(length=500)

    summary_map = {
        c["id"]: {
            "categoryId": c["id"],
            "slug": c["slug"],
            "name": c["name"],
            "productCount": 0,
            "variantCount": 0,
            "totalUnits": 0,
            "lowStockCount": 0,
            "outOfStockCount": 0,
            "inventoryValue": 0.0,
        }
        for c in categories
    }
    uncategorized = {
        "categoryId": "uncategorized",
        "slug": "uncategorized",
        "name": "Other / Uncategorized",
        "productCount": 0,
        "variantCount": 0,
        "totalUnits": 0,
        "lowStockCount": 0,
        "outOfStockCount": 0,
        "inventoryValue": 0.0,
    }

    for p in all_products:
        cat_ids = p.get("categoryIds") or []
        if not cat_ids and p.get("category"):
            cat_ids = [p["category"]]
        if not cat_ids:
            cat_ids = ["uncategorized"]

        variants = p.get("variants") or []
        p_units = sum(int(v.get("stockQuantity") or 0) for v in variants)
        p_low = sum(1 for v in variants if 0 < int(v.get("stockQuantity") or 0) <= 15)
        p_oos = sum(1 for v in variants if int(v.get("stockQuantity") or 0) <= 0)
        p_val = sum(float(v.get("price") or 0) * max(0, int(v.get("stockQuantity") or 0)) for v in variants)

        matched_any = False
        for cid in cat_ids:
            target = summary_map.get(cid)
            if not target:
                for s_item in summary_map.values():
                    if s_item["slug"] == cid:
                        target = s_item
                        break
            if target:
                matched_any = True
                target["productCount"] += 1
                target["variantCount"] += len(variants)
                target["totalUnits"] += p_units
                target["lowStockCount"] += p_low
                target["outOfStockCount"] += p_oos
                target["inventoryValue"] += p_val

        if not matched_any:
            uncategorized["productCount"] += 1
            uncategorized["variantCount"] += len(variants)
            uncategorized["totalUnits"] += p_units
            uncategorized["lowStockCount"] += p_low
            uncategorized["outOfStockCount"] += p_oos
            uncategorized["inventoryValue"] += p_val

    result = list(summary_map.values())
    if uncategorized["productCount"] > 0:
        result.append(uncategorized)

    total_units = sum(int(v.get("stockQuantity") or 0) for p in all_products for v in (p.get("variants") or []))
    total_low = sum(1 for p in all_products for v in (p.get("variants") or []) if 0 < int(v.get("stockQuantity") or 0) <= 15)
    total_oos = sum(1 for p in all_products for v in (p.get("variants") or []) if int(v.get("stockQuantity") or 0) <= 0)

    return {
        "success": True,
        "totals": {
            "totalProducts": len(all_products),
            "totalUnits": total_units,
            "lowStockCount": total_low,
            "outOfStockCount": total_oos,
        },
        "byCategory": result,
    }


@app.get("/api/admin/dashboard/analytics")
async def get_dashboard_analytics(days: int = 30, admin: Dict[str, Any] = Depends(require_admin_user)):
    inv_summary = await get_inventory_summary(admin=admin)
    orders = await orders_col.find({}).sort("createdAt", -1).to_list(length=500)
    products = await products_col.find({}).to_list(length=500)
    payments = await payments_col.find({}).to_list(length=500)
    users_count = await users_col.count_documents({})
    reviews_count = await reviews_col.count_documents({})
    subscriptions = await subscriptions_col.find({}).to_list(length=500)

    def parse_dt(val: Any) -> Optional[datetime]:
        if not val:
            return None
        try:
            s = str(val).replace("Z", "+00:00")
            dt = datetime.fromisoformat(s)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except Exception:
            return None

    def order_amount(o: Dict[str, Any]) -> float:
        return float(o.get("grandTotal") if o.get("grandTotal") is not None else (o.get("total") or 0))

    # KPI Calculations
    valid_orders = [o for o in orders if str(o.get("status", "")).upper() != "CANCELLED"]
    gross_revenue = sum(order_amount(o) for o in valid_orders)
    total_orders = len(orders)
    avg_order_value = (gross_revenue / len(valid_orders)) if valid_orders else 0.0

    # Low Stock List (<= 25 units)
    low_stock_items = []
    for p in products:
        for v in (p.get("variants") or []):
            qty = int(v.get("stockQuantity") or 0)
            if qty <= 25:
                low_stock_items.append({
                    "productId": p.get("id"),
                    "productTitle": p.get("title"),
                    "variantTitle": v.get("title"),
                    "sku": v.get("sku") or "",
                    "stockQuantity": qty,
                })
    low_stock_items.sort(key=lambda x: x["stockQuantity"])

    # Order Status Breakdown
    status_counts: Dict[str, int] = {}
    for o in orders:
        st = str(o.get("status") or "PENDING").upper()
        status_counts[st] = status_counts.get(st, 0) + 1
    order_status_breakdown = [
        {"status": st, "count": cnt}
        for st, cnt in sorted(status_counts.items(), key=lambda kv: -kv[1])
    ]

    # Payment Methods Breakdown
    pay_map: Dict[str, Dict[str, Any]] = {}
    if payments:
        for pay in payments:
            method = str(pay.get("method") or pay.get("gateway") or "UPI").upper()
            amt = float(pay.get("amount") or 0)
            if method not in pay_map:
                pay_map[method] = {"method": method, "count": 0, "amount": 0.0}
            pay_map[method]["count"] += 1
            pay_map[method]["amount"] += amt
    else:
        for o in valid_orders:
            method = str(o.get("paymentMethod") or "ONLINE / PREPAID").upper()
            amt = order_amount(o)
            if method not in pay_map:
                pay_map[method] = {"method": method, "count": 0, "amount": 0.0}
            pay_map[method]["count"] += 1
            pay_map[method]["amount"] += amt
    payment_methods = sorted(pay_map.values(), key=lambda x: -x["amount"])

    # Revenue & Orders Trend
    now_utc = datetime.now(timezone.utc)
    parsed_orders = [(parse_dt(o.get("createdAt")), order_amount(o), str(o.get("status", "")).upper()) for o in orders]
    revenue_trend = []

    if days <= 0 or days >= 365:
        # Monthly all-time buckets across last 6 months (or earliest order)
        months_map: Dict[str, Dict[str, Any]] = {}
        start_month = (now_utc.replace(day=1) - timedelta(days=150)).replace(day=1)
        for dt, _, _ in parsed_orders:
            if dt and dt.replace(day=1) < start_month:
                start_month = dt.replace(day=1)

        cur = start_month
        while cur <= now_utc:
            key = cur.strftime("%Y-%m")
            months_map[key] = {"date": key, "label": cur.strftime("%b %y"), "revenue": 0.0, "orders": 0}
            if cur.month == 12:
                cur = cur.replace(year=cur.year + 1, month=1, day=1)
            else:
                cur = cur.replace(month=cur.month + 1, day=1)

        for dt, amt, st in parsed_orders:
            if not dt:
                continue
            key = dt.strftime("%Y-%m")
            if key in months_map:
                months_map[key]["orders"] += 1
                if st != "CANCELLED":
                    months_map[key]["revenue"] += amt

        revenue_trend = list(months_map.values())
    else:
        clamped_days = max(7, min(90, days))
        day_map: Dict[str, Dict[str, Any]] = {}
        for i in range(clamped_days - 1, -1, -1):
            d = (now_utc - timedelta(days=i)).date()
            key = d.isoformat()
            day_map[key] = {"date": key, "label": d.strftime("%d %b"), "revenue": 0.0, "orders": 0}

        for dt, amt, st in parsed_orders:
            if not dt:
                continue
            key = dt.date().isoformat()
            if key in day_map:
                day_map[key]["orders"] += 1
                if st != "CANCELLED":
                    day_map[key]["revenue"] += amt

        revenue_trend = list(day_map.values())

    # Top Products by units sold or stock presence
    product_sales: Dict[str, Dict[str, Any]] = {}
    for o in valid_orders:
        for itm in (o.get("items") or []):
            title = itm.get("productTitle") or itm.get("title") or "Product"
            qty = int(itm.get("quantity") or 1)
            rev = float(itm.get("totalPrice") if itm.get("totalPrice") is not None else (float(itm.get("unitPrice") or 0) * qty))
            if title not in product_sales:
                product_sales[title] = {"title": title, "unitsSold": 0, "revenue": 0.0}
            product_sales[title]["unitsSold"] += qty
            product_sales[title]["revenue"] += rev

    top_products = sorted(product_sales.values(), key=lambda x: (-x["revenue"], -x["unitsSold"]))[:5]

    # ------------------------------------------------------------------
    # Multi-Variant Conversion by Pack Size (Trial vs 40 vs 100 vs Other)
    # ------------------------------------------------------------------
    def classify_pack_bucket(label: str) -> str:
        low = (label or "").lower()
        if any(k in low for k in ("trial", "discovery", "sample", "10 stick", "15 stick")):
            return "Discovery / Trial Pack"
        if any(k in low for k in ("40 stick", "40 pack", "pack of 40", "everyday", "40")):
            return "Pack of 40 Sticks"
        if any(k in low for k in ("100 stick", "100 pack", "pack of 100", "economy", "refill", "100")):
            return "Pack of 100 Sticks"
        return "Cups, Attars & Combos"

    pack_buckets: Dict[str, Dict[str, Any]] = {
        "Discovery / Trial Pack": {"bucket": "Discovery / Trial Pack", "catalogVariants": 0, "unitsSold": 0, "ordersCount": 0, "revenue": 0.0},
        "Pack of 40 Sticks": {"bucket": "Pack of 40 Sticks", "catalogVariants": 0, "unitsSold": 0, "ordersCount": 0, "revenue": 0.0},
        "Pack of 100 Sticks": {"bucket": "Pack of 100 Sticks", "catalogVariants": 0, "unitsSold": 0, "ordersCount": 0, "revenue": 0.0},
        "Cups, Attars & Combos": {"bucket": "Cups, Attars & Combos", "catalogVariants": 0, "unitsSold": 0, "ordersCount": 0, "revenue": 0.0},
    }
    for p in products:
        for v in (p.get("variants") or []):
            b_name = classify_pack_bucket(v.get("title") or "")
            pack_buckets[b_name]["catalogVariants"] += 1

    total_pack_units = 0
    orders_with_items = 0
    for o in valid_orders:
        o_items = o.get("items") or []
        if o_items:
            orders_with_items += 1
        seen_in_order = set()
        for itm in o_items:
            if itm.get("isGiftItem"):
                continue
            qty = int(itm.get("quantity") or 1)
            unit_p = float(
                itm.get("price")
                if itm.get("price") is not None
                else (itm.get("unitPrice") if itm.get("unitPrice") is not None else ((itm.get("variant") or {}).get("price") or 0))
            )
            line_rev = float(itm.get("totalPrice") if itm.get("totalPrice") is not None else (itm.get("total") if itm.get("total") is not None else unit_p * qty))
            if itm.get("isPureCombo") and itm.get("comboItems"):
                sub_items = itm.get("comboItems") or []
                per_sub_rev = line_rev / max(1, len(sub_items))
                for sub in sub_items:
                    b_name = classify_pack_bucket(sub.get("variantTitle") or "")
                    pack_buckets[b_name]["unitsSold"] += qty
                    pack_buckets[b_name]["revenue"] += per_sub_rev
                    total_pack_units += qty
                    seen_in_order.add(b_name)
                continue
            v_label = itm.get("variantTitle") or ((itm.get("variant") or {}).get("title")) or ""
            b_name = classify_pack_bucket(v_label)
            pack_buckets[b_name]["unitsSold"] += qty
            pack_buckets[b_name]["revenue"] += line_rev
            total_pack_units += qty
            seen_in_order.add(b_name)
        for b_name in seen_in_order:
            pack_buckets[b_name]["ordersCount"] += 1

    pack_size_analytics = []
    for row in pack_buckets.values():
        conv_rate = round((row["ordersCount"] / orders_with_items) * 100, 1) if orders_with_items > 0 else 0.0
        unit_share = round((row["unitsSold"] / total_pack_units) * 100, 1) if total_pack_units > 0 else 0.0
        pack_size_analytics.append({
            **row,
            "revenue": round(row["revenue"], 2),
            "conversionRatePct": conv_rate,
            "unitSharePct": unit_share,
        })

    # ------------------------------------------------------------------
    # Permanent Bundles Analytics (₹1,099 vs ₹999 + Top Combinations)
    # ------------------------------------------------------------------
    offer_1099_groups: Dict[str, Dict[str, Any]] = {}
    offer_999_groups: Dict[str, Dict[str, Any]] = {}
    other_bundle_groups: Dict[str, Dict[str, Any]] = {}

    for o in valid_orders:
        for itm in (o.get("items") or []):
            if itm.get("isGiftItem"):
                continue
            off_id = str(itm.get("offerId") or "")
            b_id = str(itm.get("bundleId") or "")
            if not off_id and not itm.get("isBundleItem"):
                continue
            group_key = f"{o.get('orderNumber') or o.get('id')}:{b_id or off_id or itm.get('bundleName') or 'bundle'}"
            title = itm.get("title") or itm.get("productTitle") or ((itm.get("product") or {}).get("title")) or "Pack"
            qty = int(itm.get("quantity") or 1)
            line_rev = float(itm.get("total") if itm.get("total") is not None else (float(itm.get("price") or 0) * qty))

            if "1099" in off_id or "1099" in str(itm.get("bundleName") or ""):
                target_dict = offer_1099_groups
            elif "999" in off_id or "999" in str(itm.get("bundleName") or ""):
                target_dict = offer_999_groups
            else:
                target_dict = other_bundle_groups

            if group_key not in target_dict:
                target_dict[group_key] = {"titles": [], "revenue": 0.0, "offerType": "₹1,099 (+2 Free)" if target_dict is offer_1099_groups else ("₹999 (3 Packs)" if target_dict is offer_999_groups else (itm.get("bundleName") or "Custom Bundle"))}
            if itm.get("isPureCombo") and itm.get("comboItems"):
                for sub in itm.get("comboItems") or []:
                    target_dict[group_key]["titles"].append(sub.get("title") or "Pack")
            else:
                target_dict[group_key]["titles"].append(title)
            target_dict[group_key]["revenue"] += line_rev

    combo_stats: Dict[str, Dict[str, Any]] = {}
    for g in list(offer_1099_groups.values()) + list(offer_999_groups.values()) + list(other_bundle_groups.values()):
        combo_label = " + ".join(sorted(g["titles"]))
        c_key = f"{g['offerType']}::{combo_label}"
        if c_key not in combo_stats:
            combo_stats[c_key] = {"combination": combo_label, "offerType": g["offerType"], "count": 0, "revenue": 0.0}
        combo_stats[c_key]["count"] += 1
        combo_stats[c_key]["revenue"] += g["revenue"]

    top_bundle_combos = sorted(combo_stats.values(), key=lambda x: (-x["count"], -x["revenue"]))[:5]
    rev_1099 = round(sum(g["revenue"] for g in offer_1099_groups.values()), 2)
    rev_999 = round(sum(g["revenue"] for g in offer_999_groups.values()), 2)
    bundle_analytics = {
        "offer1099Count": len(offer_1099_groups),
        "offer1099Revenue": rev_1099,
        "offer999Count": len(offer_999_groups),
        "offer999Revenue": rev_999,
        "totalBundleOrders": len(offer_1099_groups) + len(offer_999_groups) + len(other_bundle_groups),
        "topCombinations": [{**c, "revenue": round(c["revenue"], 2)} for c in top_bundle_combos],
    }

    # ------------------------------------------------------------------
    # Repeat Refill & Subscription Revenue (Subscribe & Save 15%)
    # ------------------------------------------------------------------
    active_subs = [s for s in subscriptions if str(s.get("status", "")).upper() == "ACTIVE"]
    paused_subs = [s for s in subscriptions if str(s.get("status", "")).upper() == "PAUSED"]
    cancelled_subs = [s for s in subscriptions if str(s.get("status", "")).upper() == "CANCELLED"]

    mrr = 0.0
    cadence_map: Dict[int, Dict[str, Any]] = {
        15: {"cadenceDays": 15, "count": 0, "mrr": 0.0},
        30: {"cadenceDays": 30, "count": 0, "mrr": 0.0},
        60: {"cadenceDays": 60, "count": 0, "mrr": 0.0},
    }
    for s in active_subs:
        cad = int(s.get("cadenceDays") or 30)
        if cad not in cadence_map:
            cad = 30
        sub_mrr = float(s.get("price") or 0) * int(s.get("quantity") or 1) * (30.0 / max(1, cad))
        mrr += sub_mrr
        cadence_map[cad]["count"] += 1
        cadence_map[cad]["mrr"] += sub_mrr

    historical_refill_rev = 0.0
    refill_order_count = 0
    for o in valid_orders:
        has_sub = False
        for itm in (o.get("items") or []):
            if itm.get("isSubscription") or str(itm.get("purchaseType") or "").upper() == "SUBSCRIPTION":
                has_sub = True
                qty = int(itm.get("quantity") or 1)
                historical_refill_rev += float(itm.get("total") if itm.get("total") is not None else (float(itm.get("price") or 0) * qty))
        if has_sub:
            refill_order_count += 1

    refill_analytics = {
        "activeCount": len(active_subs),
        "pausedCount": len(paused_subs),
        "cancelledCount": len(cancelled_subs),
        "totalCount": len(subscriptions),
        "monthlyRecurringRevenue": round(mrr, 2),
        "projectedAnnualRevenue": round(mrr * 12, 2),
        "historicalRefillRevenue": round(historical_refill_rev, 2),
        "refillOrderCount": refill_order_count,
        "cadenceBreakdown": [{**v, "mrr": round(v["mrr"], 2)} for v in cadence_map.values()],
    }

    return {
        "success": True,
        "kpis": {
            "grossRevenue": round(gross_revenue, 2),
            "totalOrders": total_orders,
            "averageOrderValue": round(avg_order_value, 2),
            "totalCustomers": users_count,
            "totalReviews": reviews_count,
            "totalProducts": inv_summary["totals"]["totalProducts"],
            "totalStockUnits": inv_summary["totals"]["totalUnits"],
            "lowStockCount": len(low_stock_items),
            "outOfStockCount": inv_summary["totals"]["outOfStockCount"],
        },
        "revenueTrend": revenue_trend,
        "categoryInventory": inv_summary["byCategory"],
        "orderStatusBreakdown": order_status_breakdown,
        "paymentMethods": payment_methods,
        "topProducts": top_products,
        "lowStockItems": low_stock_items[:6],
        "recentOrders": clean_mongo_docs(orders[:8]),
        "packSizeAnalytics": pack_size_analytics,
        "bundleAnalytics": bundle_analytics,
        "refillAnalytics": refill_analytics,
    }


@app.get("/api/products")
async def get_products(
    category: Optional[str] = None,
    tag: Optional[str] = None,
    isBestseller: Optional[bool] = None,
    search: Optional[str] = None,
    limit: int = 100,
):
    query = {}
    if category:
        query["$or"] = [
            {"category": category},
            {"categoryIds": category},
            {"collectionIds": category},
            {"tags": category},
        ]
    if tag:
        query["tags"] = tag
    if isBestseller is not None:
        query["isBestseller"] = isBestseller
    if search:
        regex = re.compile(re.escape(search), re.IGNORECASE)
        search_or = [
            {"title": {"$regex": regex}},
            {"subtitle": {"$regex": regex}},
            {"description": {"$regex": regex}},
            {"fragranceNotes": {"$regex": regex}},
            {"fragrance": {"$regex": regex}},
        ]
        if "$or" in query:
            query = {"$and": [{"$or": query.pop("$or")}, {"$or": search_or}], **query}
        else:
            query["$or"] = search_or

    cursor = products_col.find(query).limit(limit)
    items = await cursor.to_list(length=limit)
    return {"success": True, "products": clean_mongo_docs(items), "total": len(items)}


@app.get("/api/admin/products")
async def get_admin_products(
    category: Optional[str] = None,
    tag: Optional[str] = None,
    isBestseller: Optional[bool] = None,
    search: Optional[str] = None,
    limit: int = 100,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    return await get_products(category=category, tag=tag, isBestseller=isBestseller, search=search, limit=limit)


@app.get("/api/search/suggestions")
async def get_search_suggestions(q: str = Query("", min_length=1)):
    query_str = q.strip()
    if not query_str:
        return {"success": True, "query": "", "products": [], "collections": [], "blogs": []}

    regex = re.compile(re.escape(query_str), re.IGNORECASE)

    # 1. Matching products (up to 6)
    prod_cursor = products_col.find({
        "$or": [
            {"title": {"$regex": regex}},
            {"subtitle": {"$regex": regex}},
            {"description": {"$regex": regex}},
            {"fragranceNotes": {"$regex": regex}},
            {"category": {"$regex": regex}},
        ]
    }).limit(6)
    products = await prod_cursor.to_list(length=6)

    # 2. Matching collections/categories (up to 3)
    coll_cursor = collections_col.find({
        "$or": [
            {"title": {"$regex": regex}},
            {"description": {"$regex": regex}},
        ]
    }).limit(3)
    collections = await coll_cursor.to_list(length=3)

    # 3. Matching sacred blogs/shastras (up to 2)
    blog_cursor = blogs_col.find({
        "isPublished": True,
        "$or": [
            {"title": {"$regex": regex}},
            {"excerpt": {"$regex": regex}},
            {"category": {"$regex": regex}},
        ]
    }).limit(2)
    blogs = await blog_cursor.to_list(length=2)

    return {
        "success": True,
        "query": query_str,
        "products": clean_mongo_docs(products),
        "collections": clean_mongo_docs(collections),
        "blogs": clean_mongo_docs(blogs),
    }


@app.get("/api/products/{id_or_slug}")
async def get_product_by_id_or_slug(id_or_slug: str):
    product = await products_col.find_one({"$or": [{"slug": id_or_slug}, {"id": id_or_slug}]})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    clean_product = clean_mongo_doc(product)

    # Get related products
    related_cursor = products_col.find({
        "id": {"$ne": clean_product.get("id")},
        "category": clean_product.get("category"),
    }).limit(4)
    related = await related_cursor.to_list(length=4)
    if len(related) < 4:
        more_cursor = products_col.find({
            "id": {"$nin": [clean_product.get("id")] + [r.get("id") for r in related]}
        }).limit(4 - len(related))
        more = await more_cursor.to_list(length=4 - len(related))
        related.extend(more)

    # Get reviews for this product
    reviews_cursor = reviews_col.find({
        "$or": [
            {"productId": clean_product.get("id")},
            {"productSlug": clean_product.get("slug")},
        ]
    }).sort("createdAt", -1)
    reviews = await reviews_cursor.to_list(length=50)

    questions_cursor = product_questions_col.find({
        "$or": [
            {"productId": clean_product.get("id")},
            {"productSlug": clean_product.get("slug")},
        ]
    }).sort("createdAt", -1)
    questions = await questions_cursor.to_list(length=50)
    clean_revs = clean_mongo_docs(reviews)
    review_summary = compute_product_review_summary(clean_revs, clean_product)

    return {
        "product": clean_product,
        "relatedProducts": clean_mongo_docs(related),
        "reviews": clean_revs,
        "questions": clean_mongo_docs(questions),
        "reviewSummary": review_summary,
    }


def compute_product_review_summary(reviews: List[Dict[str, Any]], product: Dict[str, Any]) -> Dict[str, Any]:
    """Synthesizes key themes and devotional highlights from verified customer reviews."""
    themes = [
        ("Low & Clean Smoke", ["low smoke", "less smoke", "no soot", "clean", "bambooless", "charcoal", "headache", "asthma"]),
        ("Pure Sacred Aroma", ["authentic", "chandan", "sandalwood", "fragrance", "aroma", "natural", "divine", "kesar", "rose", "gulab"]),
        ("Long Burn Time", ["burn", "minutes", "slow", "long", "hour", "lasts", "lasting"]),
        ("Safe For Mandir & Home", ["temple", "mandir", "home", "family", "kids", "elders", "meditation", "puja", "aarti", "havan"]),
        ("Eco Packaging & Gift Worthy", ["pack", "packaging", "stand", "gift", "quality", "care", "box", "unbox"]),
    ]
    counts = {label: 0 for label, _ in themes}
    media_count = 0
    verified_count = 0
    total_rating = 0

    for r in reviews:
        text_blob = f"{r.get('title', '')} {r.get('body', '')} {r.get('content', '')}".lower()
        for label, kws in themes:
            if any(k in text_blob for k in kws):
                counts[label] += 1
        if r.get("unboxingImages") or r.get("unboxingVideo") or r.get("imageUrl"):
            media_count += 1
        if r.get("isVerified", True) or r.get("verifiedBuyer", True):
            verified_count += 1
        total_rating += float(r.get("rating", 5))

    total = len(reviews)
    avg = round(total_rating / total, 1) if total > 0 else float(product.get("ratingAverage") or 4.9)
    verified_pct = round((verified_count / total) * 100) if total > 0 else 100

    ranked = sorted(counts.items(), key=lambda kv: kv[1], reverse=True)
    highlight_tags = [{"label": lbl, "mentions": cnt} for lbl, cnt in ranked if cnt > 0][:4]
    if not highlight_tags:
        highlight_tags = [
            {"label": "100% Bambooless & Charcoal-Free", "mentions": 1},
            {"label": "Pure Botanical Resin Aroma", "mentions": 1},
            {"label": "Safe for Daily Home Puja", "mentions": 1},
        ]

    top_labels = [t["label"] for t in highlight_tags[:3]]
    if total > 0:
        sentence = (
            f"Across {total} devotee evaluation{'s' if total != 1 else ''} ({avg}/5 avg), "
            f"buyers most appreciate {', '.join(top_labels[:-1]) + (' & ' + top_labels[-1] if len(top_labels) > 1 else top_labels[0])}."
        )
    else:
        sentence = (
            f"Formulated for pure Gandhashastra sanctity — devotees highlight "
            f"{product.get('fragrance') or 'authentic botanical aroma'}, zero charcoal smoke, and gentle daily prayer comfort."
        )

    return {
        "totalReviews": total,
        "avgRating": avg,
        "verifiedPct": verified_pct,
        "mediaCount": media_count,
        "highlightTags": highlight_tags,
        "summarySentence": sentence,
    }


@app.post("/api/admin/products")
@app.post("/api/products")
async def create_product(product_data: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_id = f"prod-{uuid.uuid4().hex[:8]}"
    slug = product_data.get("slug")
    if not slug:
        slug = re.sub(r"[^a-z0-9]+", "-", product_data.get("title", "product").lower()).strip("-")

    existing_slug = await products_col.find_one({"slug": slug})
    if existing_slug:
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"

    category_ids = product_data.get("categoryIds") or []
    if not category_ids and product_data.get("category"):
        category_ids = [product_data["category"]]
    if not category_ids:
        category_ids = ["cat-incense"]

    collection_ids = product_data.get("collectionIds") or []
    if product_data.get("isBestseller") and "col-bestsellers" not in collection_ids:
        collection_ids.append("col-bestsellers")

    images = product_data.get("images")
    if not images:
        img_url = product_data.get("imageUrl") or "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=800&q=80"
        images = [{"url": img_url, "altText": product_data.get("title", "Product")}]

    variants = product_data.get("variants")
    if not variants or not isinstance(variants, list):
        price = float(product_data.get("price") or 299)
        compare_price = product_data.get("compareAtPrice")
        compare_val = float(compare_price) if compare_price not in (None, "") else None
        stock_qty = int(product_data.get("stockQuantity") if product_data.get("stockQuantity") is not None else 100)
        pack_size = product_data.get("packSize") or "Standard Pack"
        variants = [
            {
                "id": f"var-{uuid.uuid4().hex[:6]}",
                "productId": new_id,
                "title": pack_size,
                "sku": f"VP-{new_id[-6:].upper()}",
                "price": price,
                "compareAtPrice": compare_val,
                "stockQuantity": stock_qty,
                "fragrance": product_data.get("fragrance") or "",
                "isDefault": True,
            }
        ]
    else:
        for idx, v in enumerate(variants):
            if not v.get("id"):
                v["id"] = f"var-{uuid.uuid4().hex[:6]}"
            v["productId"] = new_id
            v["price"] = float(v.get("price") or 0)
            if v.get("compareAtPrice") not in (None, ""):
                v["compareAtPrice"] = float(v["compareAtPrice"])
            v["stockQuantity"] = int(v.get("stockQuantity") if v.get("stockQuantity") is not None else 0)
            if idx == 0 and "isDefault" not in v:
                v["isDefault"] = True

    doc = {
        "id": new_id,
        "slug": slug,
        "title": (product_data.get("title") or "Untitled Product").strip(),
        "subtitle": (product_data.get("subtitle") or "").strip(),
        "shortDesc": (product_data.get("shortDesc") or "").strip(),
        "description": (product_data.get("description") or product_data.get("shortDesc") or "").strip(),
        "usageGuide": (product_data.get("usageGuide") or "").strip(),
        "ingredients": (product_data.get("ingredients") or "").strip(),
        "benefits": (product_data.get("benefits") or "").strip(),
        "shippingInfo": (product_data.get("shippingInfo") or "").strip(),
        "brand": product_data.get("brand") or "VedaPavitra",
        "badgeText": (product_data.get("badgeText") or "").strip(),
        "fragrance": (product_data.get("fragrance") or "").strip(),
        "category": category_ids[0],
        "categoryIds": category_ids,
        "collectionIds": collection_ids,
        "images": images,
        "videoUrl": (product_data.get("videoUrl") or "").strip(),
        "variants": variants,
        "isPublished": product_data.get("isPublished", True),
        "isBestseller": bool(product_data.get("isBestseller", False)),
        "isFeatured": bool(product_data.get("isFeatured", False)),
        "ratingAverage": float(product_data.get("ratingAverage", 4.9)),
        "ratingCount": int(product_data.get("ratingCount", 12)),
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }

    await products_col.insert_one(doc)
    created = await products_col.find_one({"id": new_id})

    # Notify active community subscribers about the new product arrival
    first_price = variants[0].get("price") if variants else None
    price_str = f"₹{int(float(first_price))}" if first_price else ""
    img_str = (images[0].get("url") if images else "") or ""
    asyncio.create_task(
        notify_subscribers_of_addition(
            event_type="NEW_PRODUCT",
            title=doc["title"],
            subtitle=doc.get("subtitle") or doc.get("shortDesc") or "",
            relative_path=f"/products/{doc['slug']}",
            image_url=img_str,
            price_text=price_str,
        )
    )

    return {"success": True, "product": clean_mongo_doc(created)}


@app.get("/api/admin/products/{id_or_slug}")
async def get_admin_product_by_id_or_slug(id_or_slug: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    product = await products_col.find_one({"$or": [{"slug": id_or_slug}, {"id": id_or_slug}]})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"success": True, "product": clean_mongo_doc(product)}


@app.patch("/api/admin/products/{product_id}")
@app.put("/api/admin/products/{product_id}")
@app.put("/api/products/{product_id}")
async def update_product(product_id: str, updates: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    if "_id" in updates:
        del updates["_id"]

    # Check if variant stock update
    if updates.get("variantId") and updates.get("stockQuantity") is not None:
        product = await products_col.find_one({"$or": [{"id": product_id}, {"slug": product_id}]})
        if not product:
            raise HTTPException(status_code=404, detail="Product not found")
        variants = product.get("variants", [])
        for v in variants:
            if v.get("id") == updates["variantId"]:
                v["stockQuantity"] = int(updates["stockQuantity"])
                break
        await products_col.update_one(
            {"_id": product["_id"]},
            {"$set": {"variants": variants, "updatedAt": datetime.now(timezone.utc).isoformat()}}
        )
        if int(updates["stockQuantity"]) > 0:
            await mark_stock_alerts_ready(product.get("id"), updates["variantId"], product.get("title", "Product"))
        updated = await products_col.find_one({"_id": product["_id"]})
        return {"success": True, "product": clean_mongo_doc(updated)}

    updates["updatedAt"] = datetime.now(timezone.utc).isoformat()
    res = await products_col.update_one(
        {"$or": [{"id": product_id}, {"slug": product_id}]},
        {"$set": updates},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")

    updated = await products_col.find_one({"$or": [{"id": product_id}, {"slug": product_id}]})
    if updated and isinstance(updated.get("variants"), list):
        for v in updated["variants"]:
            if int(v.get("stockQuantity") or 0) > 0:
                await mark_stock_alerts_ready(updated.get("id"), v.get("id"), updated.get("title", "Product"))
    return {"success": True, "product": clean_mongo_doc(updated)}


async def mark_stock_alerts_ready(product_id: str, variant_id: str, product_title: str):
    if not product_id or not variant_id:
        return
    now_iso = datetime.now(timezone.utc).isoformat()
    await stock_alerts_col.update_many(
        {"productId": product_id, "variantId": variant_id, "status": "WAITING"},
        {"$set": {"status": "RESTOCK_READY", "restockedAt": now_iso, "productTitle": product_title}},
    )


@app.patch("/api/admin/products/{product_id}/discount")
async def update_product_discount(
    product_id: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    """Apply, update, or remove a product-level discount across all variants cleanly."""
    product = await products_col.find_one({"$or": [{"id": product_id}, {"slug": product_id}]})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    action = (payload.get("action") or "APPLY").upper()
    discount_type = (payload.get("discountType") or "PERCENTAGE").upper()
    value = float(payload.get("value") or 0)
    badge_override = (payload.get("badgeText") or "").strip()

    variants = product.get("variants", [])
    updated_variants = []

    if action == "REMOVE" or value <= 0:
        for v in variants:
            v_copy = dict(v)
            base_price = float(v_copy.get("originalPrice") or v_copy.get("compareAtPrice") or v_copy.get("price") or 0)
            v_copy["price"] = round(base_price)
            v_copy.pop("originalPrice", None)
            v_copy["compareAtPrice"] = None
            updated_variants.append(v_copy)

        update_fields = {
            "variants": updated_variants,
            "discountConfig": None,
            "discountBadge": "",
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        if payload.get("clearBadgeText"):
            update_fields["badgeText"] = ""
    else:
        for v in variants:
            v_copy = dict(v)
            base_price = float(v_copy.get("originalPrice") or v_copy.get("compareAtPrice") or v_copy.get("price") or 0)
            if base_price <= 0:
                base_price = float(v_copy.get("price") or 0)

            if discount_type == "PERCENTAGE":
                pct = max(1.0, min(90.0, value))
                new_price = max(1, round(base_price * (100.0 - pct) / 100.0))
            elif discount_type == "FLAT_AMOUNT":
                new_price = max(1, round(base_price - value))
            else:
                new_price = max(1, round(value))

            v_copy["originalPrice"] = round(base_price)
            v_copy["compareAtPrice"] = round(base_price) if base_price > new_price else None
            v_copy["price"] = new_price
            updated_variants.append(v_copy)

        badge_label = badge_override or (
            f"{int(value)}% OFF" if discount_type == "PERCENTAGE" else (f"₹{int(value)} OFF" if discount_type == "FLAT_AMOUNT" else f"SPECIAL ₹{int(value)}")
        )
        update_fields = {
            "variants": updated_variants,
            "discountConfig": {
                "isActive": True,
                "discountType": discount_type,
                "value": value,
                "label": badge_label,
                "updatedAt": datetime.now(timezone.utc).isoformat(),
            },
            "discountBadge": badge_label,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        if payload.get("syncBadgeText"):
            update_fields["badgeText"] = badge_label

    await products_col.update_one({"_id": product["_id"]}, {"$set": update_fields})
    updated = await products_col.find_one({"_id": product["_id"]})
    return {"success": True, "product": clean_mongo_doc(updated)}


@app.delete("/api/admin/products/{product_id}")
@app.delete("/api/products/{product_id}")
async def delete_product(product_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await products_col.delete_one({"$or": [{"id": product_id}, {"slug": product_id}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"success": True, "message": "Product removed from catalog"}


# ==============================================================================
# Collections API
# ==============================================================================
@app.get("/api/collections")
async def get_collections():
    cursor = collections_col.find({})
    items = await cursor.to_list(length=100)
    return {"collections": clean_mongo_docs(items)}


@app.get("/api/admin/collections")
async def get_admin_collections(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_collections()


@app.get("/api/collections/{slug}")
async def get_collection_by_slug(slug: str):
    col_doc = await collections_col.find_one({"$or": [{"slug": slug}, {"id": slug}]})

    # Find matching products across categoryIds, collectionIds, category, and tags
    query = {}
    if slug == "bestsellers":
        query = {"$or": [{"isBestseller": True}, {"collectionIds": "col-bestsellers"}]}
    elif slug == "bambooless-incense-sticks":
        query = {"$or": [{"categoryIds": "cat-incense"}, {"category": "cat-incense"}, {"category": "Bambooless Incense"}, {"tags": "bambooless"}]}
    elif slug == "organic-havan-cups":
        query = {"$or": [{"categoryIds": "cat-havan"}, {"category": "cat-havan"}, {"category": "Havan Cups"}, {"tags": "havan-cups"}]}
    elif slug == "charcoal-free-dhoop-cones":
        query = {"$or": [{"categoryIds": "cat-dhoop"}, {"category": "cat-dhoop"}, {"category": "Dhoop Cones"}, {"tags": "dhoop"}]}
    elif slug == "alcohol-free-attar-sprays":
        query = {"$or": [{"categoryIds": "cat-attar"}, {"category": "cat-attar"}, {"category": "Attar Sprays"}, {"tags": "attar"}]}
    elif slug == "curated-puja-combos":
        query = {"$or": [{"categoryIds": "cat-combos"}, {"category": "cat-combos"}, {"category": "Combos & Gifts"}, {"tags": "combos"}]}
    elif col_doc:
        col_id = col_doc.get("id", "")
        col_title = col_doc.get("title", "")
        regex_title = re.compile(re.escape(col_title), re.IGNORECASE) if col_title else None
        or_clauses = [
            {"category": col_id},
            {"category": slug},
            {"categoryIds": col_id},
            {"categoryIds": slug},
            {"tags": slug},
            {"collectionIds": col_id},
            {"collectionIds": slug},
        ]
        if regex_title:
            or_clauses.append({"category": {"$regex": regex_title}})
        query = {"$or": or_clauses}

    p_cursor = products_col.find(query)
    products = await p_cursor.to_list(length=100)

    # Fallback if no explicit collection doc found
    if not col_doc:
        col_doc = {
            "title": slug.replace("-", " ").title(),
            "slug": slug,
            "description": "Pure handcrafted Vedic devotional essentials crafted according to sacred Gandhashastra vidhi.",
            "heroImage": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1400&q=80",
        }

    return {
        "collection": clean_mongo_doc(col_doc),
        "products": clean_mongo_docs(products),
    }


@app.post("/api/admin/collections")
async def create_collection(data: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_id = f"col-{uuid.uuid4().hex[:8]}"
    data["id"] = new_id
    if not data.get("slug"):
        data["slug"] = re.sub(r"[^a-z0-9]+", "-", data.get("title", "collection").lower()).strip("-")
    data["createdAt"] = datetime.now(timezone.utc).isoformat()
    await collections_col.insert_one(data)
    created = await collections_col.find_one({"id": new_id})
    asyncio.create_task(
        notify_subscribers_of_addition(
            event_type="NEW_COLLECTION",
            title=data.get("title") or data.get("name") or "New Collection",
            subtitle=data.get("description") or "",
            relative_path=f"/collections/{data['slug']}",
            image_url=data.get("imageUrl") or "",
        )
    )
    return {"success": True, "collection": clean_mongo_doc(created)}


@app.put("/api/admin/collections/{col_id}")
async def update_collection(col_id: str, updates: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    if "_id" in updates:
        del updates["_id"]
    res = await collections_col.update_one(
        {"$or": [{"id": col_id}, {"slug": col_id}]},
        {"$set": updates},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Collection not found")
    updated = await collections_col.find_one({"$or": [{"id": col_id}, {"slug": col_id}]})
    return {"success": True, "collection": clean_mongo_doc(updated)}


@app.delete("/api/admin/collections/{col_id}")
async def delete_collection(col_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await collections_col.delete_one({"$or": [{"id": col_id}, {"slug": col_id}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Collection not found")
    return {"success": True, "message": "Collection deleted"}


# ==============================================================================
# Banners & Marketing API
# ==============================================================================
DEFAULT_DIYA_SHOWCASE = {
    "id": "diya_showcase",
    "isActive": True,
    "badge": "100% Panchaloha Brass • Temple Grade",
    "title": "Solid Handcrafted Brass Akhand Diya",
    "price": 499,
    "originalPrice": 799,
    "discountText": "37% OFF",
    "taxNote": "Inclusive of all taxes",
    "description": "Cast in heavy temple brass by traditional artisans. Features hand-carved lotus petal engraving, a deep oil reservoir for uninterrupted all-day lighting, and a balanced weighted pedestal. Consecrated for daily grah shuddhi and auspicious deepam puja.",
    "highlights": [
        "Heavy Brass (240g)",
        "Deep 8-Hour Reservoir",
        "Zero Carbon Emissions",
        "Traditional Baati Spout",
    ],
    "ctaText": "Bring Akhand Diya Home — ₹499",
    "productId": "prod-solid-brass-diya",
    "variantId": "var-bd-01",
    "showTempleBell": True,
    "bellTooltip": "Click to ring sacred temple bell (घण्टा नाद)",
}


@app.get("/api/banners")
async def get_banners():
    cursor = banners_col.find({}).sort("sortOrder", 1)
    slides = await cursor.to_list(length=20)
    promo = await promo_banner_col.find_one({})
    promo_doc = clean_mongo_doc(promo) or {}

    # Multi-hamper support
    hampers = []
    if promo_doc:
        if "hampers" in promo_doc and isinstance(promo_doc["hampers"], list) and len(promo_doc["hampers"]) > 0:
            hampers = promo_doc["hampers"]
        else:
            hampers = [promo_doc]

    seasonal_cursor = seasonal_banners_col.find({}).sort("sortOrder", 1)
    seasonal_banners = await seasonal_cursor.to_list(length=20)
    diya_showcase = await diya_showcase_col.find_one({"id": "diya_showcase"})
    if not diya_showcase:
        diya_showcase = DEFAULT_DIYA_SHOWCASE
    return {
        "slides": clean_mongo_docs(slides),
        "promoBanner": promo_doc,
        "hampers": hampers,
        "seasonalBanners": clean_mongo_docs(seasonal_banners),
        "diyaShowcase": clean_mongo_doc(diya_showcase),
    }


@app.get("/api/admin/banners")
async def get_admin_banners(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_banners()


@app.post("/api/admin/banners")
async def save_banners(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    slides = payload.get("slides")
    promo_banner = payload.get("promoBanner")
    hampers = payload.get("hampers")
    seasonal_banners = payload.get("seasonalBanners")
    diya_showcase = payload.get("diyaShowcase")

    if slides is not None:
        await banners_col.delete_many({})
        for idx, slide in enumerate(slides):
            if "_id" in slide:
                del slide["_id"]
            slide["sortOrder"] = idx
            await banners_col.insert_one(slide)

    if hampers is not None and isinstance(hampers, list) and len(hampers) > 0:
        cleaned_hampers = []
        for idx, h in enumerate(hampers):
            if isinstance(h, dict):
                h_copy = dict(h)
                if "_id" in h_copy:
                    del h_copy["_id"]
                h_copy["sortOrder"] = idx
                cleaned_hampers.append(h_copy)
        doc_to_save = dict(cleaned_hampers[0])
        doc_to_save["hampers"] = cleaned_hampers
        if "_id" in doc_to_save:
            del doc_to_save["_id"]
        await promo_banner_col.delete_many({})
        await promo_banner_col.insert_one(doc_to_save)
    elif promo_banner is not None:
        if "_id" in promo_banner:
            del promo_banner["_id"]
        await promo_banner_col.delete_many({})
        await promo_banner_col.insert_one(promo_banner)

    if seasonal_banners is not None:
        prev_sb_count = await seasonal_banners_col.count_documents({})
        await seasonal_banners_col.delete_many({})
        for idx, sb in enumerate(seasonal_banners):
            if "_id" in sb:
                del sb["_id"]
            sb["sortOrder"] = idx
            await seasonal_banners_col.insert_one(sb)
        if len(seasonal_banners) > prev_sb_count and seasonal_banners[-1]:
            newest = seasonal_banners[-1]
            asyncio.create_task(
                notify_subscribers_of_addition(
                    event_type="NEW_OFFER",
                    title=newest.get("heading") or "New Seasonal Offer",
                    subtitle=newest.get("subheading") or "",
                    relative_path=newest.get("ctaLink") or "/collections/bestsellers",
                    image_url=newest.get("imageUrl") or newest.get("image") or "",
                )
            )

    if diya_showcase is not None:
        diya_showcase["id"] = "diya_showcase"
        if "_id" in diya_showcase:
            del diya_showcase["_id"]
        await diya_showcase_col.update_one({"id": "diya_showcase"}, {"$set": diya_showcase}, upsert=True)

    return {"success": True, "message": "Banners, hampers, and 3D Showcase updated in MongoDB successfully"}


@app.get("/api/diya-showcase")
async def get_diya_showcase():
    showcase = await diya_showcase_col.find_one({"id": "diya_showcase"})
    if not showcase:
        await diya_showcase_col.insert_one(DEFAULT_DIYA_SHOWCASE.copy())
        showcase = DEFAULT_DIYA_SHOWCASE
    return clean_mongo_doc(showcase)


@app.get("/api/admin/diya-showcase")
async def get_admin_diya_showcase(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_diya_showcase()


@app.post("/api/admin/diya-showcase")
async def save_diya_showcase(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    payload["id"] = "diya_showcase"
    if "_id" in payload:
        del payload["_id"]
    await diya_showcase_col.update_one({"id": "diya_showcase"}, {"$set": payload}, upsert=True)
    return {"success": True, "message": "3D Diya showcase updated successfully", "showcase": clean_mongo_doc(payload)}


# ==============================================================================
# Admin Media Direct Upload API
# ==============================================================================
@app.post("/api/admin/upload")
@app.post("/api/admin/upload-video")
async def upload_admin_media(file: UploadFile = File(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Directly uploads admin image/video file (up to 35MB), saves to static /uploads directory, and returns path."""
    try:
        allowed_extensions = {
            ".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".avif",
            ".mp4", ".webm", ".mov", ".m4v", ".ogg",
        }
        orig_name = file.filename or "uploaded_media.jpg"
        ext = os.path.splitext(orig_name)[1].lower()
        if not ext or ext not in allowed_extensions:
            ext = ".jpg"

        clean_base = re.sub(r'[^a-zA-Z0-9_-]', '_', os.path.splitext(orig_name)[0])[:30]
        is_video = ext in {".mp4", ".webm", ".mov", ".m4v", ".ogg"}
        prefix = "video_" if is_video else "upload_"
        safe_name = f"{prefix}{uuid.uuid4().hex[:10]}_{clean_base}{ext}"
        file_path = os.path.join(UPLOADS_DIR, safe_name)

        contents = await file.read()
        if len(contents) == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        max_size = 35 * 1024 * 1024
        if len(contents) > max_size:
            raise HTTPException(
                status_code=400,
                detail=f"File exceeds maximum allowed size of 35MB (Uploaded: {len(contents) / (1024 * 1024):.2f}MB)",
            )

        with open(file_path, "wb") as f:
            f.write(contents)

        file_url = f"/uploads/{safe_name}"
        return {
            "success": True,
            "url": file_url,
            "filename": safe_name,
            "size": len(contents),
            "mediaType": "video" if is_video else "image",
            "message": "File uploaded successfully to server.",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload error: {str(e)}")


@app.post("/api/admin/upload-base64")
async def upload_admin_media_base64(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Receives base64 data URI fallback from browser and persists file to /uploads directory."""
    try:
        data_url = payload.get("data")
        filename = payload.get("filename", "image.png")
        if not data_url or not data_url.startswith("data:image/"):
            raise HTTPException(status_code=400, detail="Invalid data URL format")

        header, b64_str = data_url.split(",", 1)
        ext = ".png"
        if "image/jpeg" in header or "image/jpg" in header:
            ext = ".jpg"
        elif "image/webp" in header:
            ext = ".webp"
        elif "image/svg+xml" in header:
            ext = ".svg"
        elif "image/gif" in header:
            ext = ".gif"

        clean_base = re.sub(r'[^a-zA-Z0-9_-]', '_', os.path.splitext(filename)[0])[:30]
        safe_name = f"{uuid.uuid4().hex[:10]}_{clean_base}{ext}"
        file_path = os.path.join(UPLOADS_DIR, safe_name)

        file_bytes = base64.b64decode(b64_str)
        if not file_bytes:
            raise HTTPException(status_code=400, detail="Decoded image is empty.")
        if len(file_bytes) > 15 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Image exceeds maximum allowed size of 15MB.")
        with open(file_path, "wb") as f:
            f.write(file_bytes)

        file_url = f"/uploads/{safe_name}"
        return {
            "success": True,
            "url": file_url,
            "filename": safe_name,
            "size": len(file_bytes),
            "message": "Base64 image saved successfully.",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Base64 save error: {str(e)}")


# ==============================================================================
# Brand Identity & Storefront Settings API
# ==============================================================================
DEFAULT_HEADER_MENUS = [
    {"id": "menu-attar", "label": "Alcohol-Free Attar", "href": "/collections/alcohol-free-attar-sprays", "isNew": True, "hasMegaMenu": False, "isVisible": True, "openInNewTab": False},
    {"id": "menu-shop", "label": "Pooja Shop", "href": "/collections", "isNew": False, "hasMegaMenu": True, "isVisible": True, "openInNewTab": False},
    {"id": "menu-bestsellers", "label": "Bestsellers", "href": "/collections/bestsellers", "isNew": False, "hasMegaMenu": False, "isVisible": True, "openInNewTab": False},
    {"id": "menu-combos", "label": "Best Seller Combo", "href": "/collections/curated-puja-combos", "isNew": False, "hasMegaMenu": False, "isVisible": True, "openInNewTab": False},
    {"id": "menu-mission", "label": "Our Mission", "href": "/pages/about-us", "isNew": False, "hasMegaMenu": False, "isVisible": True, "openInNewTab": False},
    {"id": "menu-journal", "label": "Journal", "href": "/blogs", "isNew": False, "hasMegaMenu": False, "isVisible": True, "openInNewTab": False},
]


@app.get("/api/settings")
async def get_site_settings():
    settings = await settings_col.find_one({"id": "site_settings"})
    if not settings:
        default_settings = {
            "id": "site_settings",
            "brandName": "VedaPavitra",
            "brandTagline": "Pure Vedic Samagri & Devotional Essentials",
            "brandLogo": "",
            "logoWidth": 180,
            "logoHeight": 44,
            "brandEmblem": "",
            "announcementText": "✦ Free Sacred Ganga Jal with orders above ₹999 | Pure Temple Organic ✦",
            "announcementEnabled": True,
            "primaryColor": "#C8822A",
            "accentColor": "#9B3828",
            "freeShippingThreshold": 499,
            "flatShippingFee": 50,
            "codEnabled": True,
            "ritualQuizEnabled": True,
            "chatbotEnabled": True,
            "contactPhone": "+91 (0120) 489-7200",
            "contactEmail": "care@vedapavitra.com",
            "whatsappNumber": "919876543210",
            "registeredAddress": "VedaPavitra Vedic Wellness, Plot 42, Udyog Vihar, Sahibabad, Ghaziabad, UP - 201010",
            "gstin": "07AABCU9603R1ZM",
            "instagram": "https://instagram.com/vedapavitra",
            "youtube": "https://youtube.com/@vedapavitra",
            "headerMenus": DEFAULT_HEADER_MENUS,
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        await settings_col.insert_one(default_settings)
        settings = default_settings
    elif "headerMenus" not in settings or not isinstance(settings.get("headerMenus"), list):
        settings["headerMenus"] = DEFAULT_HEADER_MENUS
    if "ritualQuizEnabled" not in settings:
        settings["ritualQuizEnabled"] = True
    if "chatbotEnabled" not in settings:
        settings["chatbotEnabled"] = True
    return clean_mongo_doc(settings)


@app.patch("/api/admin/settings/ritual-quiz")
async def toggle_ritual_quiz(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Enable or disable the storefront 3-Step Ritual Finder Quiz."""
    enabled = bool(payload.get("ritualQuizEnabled", True))
    await settings_col.update_one(
        {"id": "site_settings"},
        {"$set": {"id": "site_settings", "ritualQuizEnabled": enabled, "updatedAt": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return {"success": True, "ritualQuizEnabled": enabled}


@app.patch("/api/admin/settings/chatbot")
async def toggle_chatbot(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Enable or disable the storefront Sadhna AI Devotional Chatbot widget."""
    enabled = bool(payload.get("chatbotEnabled", True))
    await settings_col.update_one(
        {"id": "site_settings"},
        {"$set": {"id": "site_settings", "chatbotEnabled": enabled, "updatedAt": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return {"success": True, "chatbotEnabled": enabled}


@app.get("/api/admin/settings")
async def get_admin_site_settings(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_site_settings()


@app.post("/api/admin/settings")
@app.put("/api/admin/settings")
async def save_site_settings(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    payload["id"] = "site_settings"
    payload["updatedAt"] = datetime.now(timezone.utc).isoformat()
    if "_id" in payload:
        del payload["_id"]
    await settings_col.update_one({"id": "site_settings"}, {"$set": payload}, upsert=True)
    saved = await settings_col.find_one({"id": "site_settings"})
    return {"success": True, "message": "Brand identity & settings saved successfully", "settings": clean_mongo_doc(saved)}


@app.get("/api/admin/routes-catalog")
async def get_dynamic_routes_catalog(admin: Dict[str, Any] = Depends(require_admin_user)):
    """Dynamically analyzes all storefront static pages, collections, categories, products, and blog posts."""
    core_pages = [
        {"label": "Home Page", "path": "/", "group": "Core Pages", "meta": "Main Storefront Landing"},
        {"label": "All Collections Catalog", "path": "/collections", "group": "Core Pages", "meta": "Browse All Categories"},
        {"label": "Bestsellers Showcase", "path": "/collections/bestsellers", "group": "Core Pages", "meta": "Top Selling Products"},
        {"label": "Product Search", "path": "/search", "group": "Core Pages", "meta": "Search Page"},
        {"label": "Sacred Journal & Blogs", "path": "/blogs", "group": "Core Pages", "meta": "Editorial & Puja Guides"},
        {"label": "Track Your Order", "path": "/track-order", "group": "Core Pages", "meta": "Live Dispatch Lookup"},
        {"label": "Shopping Cart", "path": "/cart", "group": "Core Pages", "meta": "Full Cart View"},
        {"label": "Checkout", "path": "/checkout", "group": "Core Pages", "meta": "Order Placement"},
        {"label": "Devotee Account", "path": "/account", "group": "Core Pages", "meta": "Profile & Saved Addresses"},
        {"label": "Order History", "path": "/account/orders", "group": "Core Pages", "meta": "Customer Orders"},
        {"label": "Sacred Wishlist", "path": "/account/wishlist", "group": "Core Pages", "meta": "Saved Favorites"},
        {"label": "About Our Mission", "path": "/pages/about-us", "group": "Brand & Policies", "meta": "Brand Philosophy"},
        {"label": "Wholesale / Mandir Bulk", "path": "/pages/wholesale", "group": "Brand & Policies", "meta": "Temple & Ashram Orders"},
        {"label": "Contact & Seva Desk", "path": "/pages/contact", "group": "Brand & Policies", "meta": "Customer Support"},
        {"label": "FAQs & Vidhi Help", "path": "/pages/faq", "group": "Brand & Policies", "meta": "Frequently Asked Questions"},
        {"label": "Shipping Policy", "path": "/pages/shipping-policy", "group": "Brand & Policies", "meta": "Delivery & Dispatch"},
        {"label": "Return & Refund Policy", "path": "/pages/return-refund-policy", "group": "Brand & Policies", "meta": "Replacement Rules"},
        {"label": "Privacy Policy", "path": "/pages/privacy-policy", "group": "Brand & Policies", "meta": "Privacy & Data"},
        {"label": "Terms & Conditions", "path": "/pages/terms-and-conditions", "group": "Brand & Policies", "meta": "Terms of Service"},
    ]

    seen_paths = {p["path"] for p in core_pages}
    routes: List[Dict[str, Any]] = list(core_pages)

    # Dynamic Collections / Categories (MongoDB + Default Categories)
    cat_res = await get_categories()
    for c in cat_res.get("categories", []):
        slug = c.get("slug")
        if not slug:
            continue
        path = f"/collections/{slug}"
        if path in seen_paths:
            continue
        seen_paths.add(path)
        routes.append({
            "label": c.get("name") or c.get("title") or slug,
            "path": path,
            "group": "Collections & Categories",
            "meta": "Category / Collection",
        })

    # Dynamic Active Products
    prods = await products_col.find({}, {"id": 1, "slug": 1, "title": 1, "category": 1}).sort("title", 1).to_list(length=250)
    for p in prods:
        slug = p.get("slug")
        if not slug:
            continue
        path = f"/products/{slug}"
        if path in seen_paths:
            continue
        seen_paths.add(path)
        routes.append({
            "label": p.get("title") or slug,
            "path": path,
            "group": "Products",
            "meta": p.get("category") or "Product Page",
        })

    # Dynamic Published Blogs
    blogs = await blogs_col.find({}, {"id": 1, "slug": 1, "title": 1, "category": 1}).sort("publishedAt", -1).to_list(length=150)
    for b in blogs:
        slug = b.get("slug")
        if not slug:
            continue
        path = f"/blogs/{slug}"
        if path in seen_paths:
            continue
        seen_paths.add(path)
        routes.append({
            "label": b.get("title") or slug,
            "path": path,
            "group": "Journal / Blogs",
            "meta": b.get("category") or "Article",
        })

    counts = {
        "core": len([r for r in routes if r["group"] in ("Core Pages", "Brand & Policies")]),
        "collections": len([r for r in routes if r["group"] == "Collections & Categories"]),
        "products": len([r for r in routes if r["group"] == "Products"]),
        "blogs": len([r for r in routes if r["group"] == "Journal / Blogs"]),
    }
    return {"success": True, "routes": routes, "counts": counts}


# ==============================================================================
# Platform Storefront Sections Manager API (Enable / Disable / Delete / Reorder)
# ==============================================================================
@app.get("/api/sections")
async def get_public_sections():
    """Returns list of active, non-deleted storefront sections in configured display order."""
    cursor = sections_col.find({"isEnabled": True, "isDeleted": {"$ne": True}}).sort("sortOrder", 1)
    sections = await cursor.to_list(length=100)
    if not sections:
        sections = [s for s in DEFAULT_SECTIONS if s.get("isEnabled") and not s.get("isDeleted")]
    return {"sections": clean_mongo_docs(sections)}


@app.get("/api/admin/sections")
async def get_admin_sections(admin: Dict[str, Any] = Depends(require_admin_user)):
    """Returns all sections for admin customizer."""
    cursor = sections_col.find({}).sort("sortOrder", 1)
    sections = await cursor.to_list(length=100)
    if not sections:
        await sections_col.insert_many([dict(s) for s in DEFAULT_SECTIONS])
        cursor = sections_col.find({}).sort("sortOrder", 1)
        sections = await cursor.to_list(length=100)
    return {"sections": clean_mongo_docs(sections)}


@app.post("/api/admin/sections")
async def create_admin_section(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    now = datetime.now(timezone.utc).isoformat()
    sec_id = payload.get("id") or f"sec-{uuid.uuid4().hex[:8]}"
    payload["id"] = sec_id
    payload["key"] = payload.get("key") or sec_id
    payload["isEnabled"] = payload.get("isEnabled", True)
    payload["isDeleted"] = False
    payload["updatedAt"] = now
    if "_id" in payload:
        del payload["_id"]
    await sections_col.update_one({"id": sec_id}, {"$set": payload}, upsert=True)
    created = await sections_col.find_one({"id": sec_id})
    return {"success": True, "message": "Section saved successfully", "section": clean_mongo_doc(created)}


@app.put("/api/admin/sections/{section_id}")
@app.patch("/api/admin/sections/{section_id}")
async def update_admin_section(section_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    payload["updatedAt"] = datetime.now(timezone.utc).isoformat()
    if "_id" in payload:
        del payload["_id"]
    await sections_col.update_one({"$or": [{"id": section_id}, {"key": section_id}]}, {"$set": payload})
    updated = await sections_col.find_one({"$or": [{"id": section_id}, {"key": section_id}]})
    if not updated:
        raise HTTPException(status_code=404, detail="Section not found")
    return {"success": True, "message": "Section updated successfully", "section": clean_mongo_doc(updated)}


@app.delete("/api/admin/sections/{section_id}")
async def delete_admin_section(section_id: str, hard: bool = Query(False), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Deletes or marks section as deleted so it never appears on storefront."""
    if hard:
        await sections_col.delete_one({"$or": [{"id": section_id}, {"key": section_id}]})
        return {"success": True, "message": f"Section '{section_id}' permanently deleted successfully"}

    await sections_col.update_one(
        {"$or": [{"id": section_id}, {"key": section_id}]},
        {"$set": {"isDeleted": True, "isEnabled": False, "deletedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "message": f"Section '{section_id}' deleted from platform successfully"}


@app.post("/api/admin/sections/reset")
async def reset_admin_sections(admin: Dict[str, Any] = Depends(require_admin_user)):
    """Restores all factory storefront sections to their default state."""
    await sections_col.delete_many({})
    await sections_col.insert_many([dict(s) for s in DEFAULT_SECTIONS])
    cursor = sections_col.find({}).sort("sortOrder", 1)
    sections = await cursor.to_list(length=100)
    return {"success": True, "message": "All platform sections restored to default", "sections": clean_mongo_docs(sections)}



# ==============================================================================
# Orders & Fulfillment API
# ==============================================================================
@app.get("/api/orders")
async def get_user_orders(request: Request, limit: int = 50):
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required to view orders")
    payload = get_authenticated_user_from_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    if payload.get("role") in ("ADMIN", "SUPER_ADMIN"):
        cursor = orders_col.find({}).sort("createdAt", -1).limit(limit)
    else:
        cursor = orders_col.find({
            "$or": [
                {"userId": payload.get("id")},
                {"customerEmail": (payload.get("email") or "").lower()},
            ]
        }).sort("createdAt", -1).limit(limit)
    orders = await cursor.to_list(length=limit)
    return {"orders": clean_mongo_docs(orders), "total": len(orders)}


@app.get("/api/admin/orders")
async def get_orders(limit: int = 50, admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = orders_col.find({}).sort("createdAt", -1).limit(limit)
    orders = await cursor.to_list(length=limit)
    return {"orders": clean_mongo_docs(orders), "total": len(orders)}


def _is_order_owner_or_admin(order: Dict[str, Any], auth_payload: Optional[Dict[str, Any]]) -> bool:
    if not auth_payload:
        return False
    if auth_payload.get("role") in ("ADMIN", "SUPER_ADMIN"):
        return True
    uid = auth_payload.get("id")
    uemail = (auth_payload.get("email") or "").strip().lower()
    if uid and order.get("userId") == uid:
        return True
    ord_email = (order.get("customerEmail") or order.get("email") or (order.get("shippingAddress") or {}).get("email") or "").strip().lower()
    if uemail and ord_email and ord_email == uemail:
        return True
    return False


def _redact_order_pii(order_doc: Dict[str, Any]) -> Dict[str, Any]:
    clean = clean_mongo_doc(order_doc) or {}
    addr = dict(clean.get("shippingAddress") or {})
    raw_name = str(addr.get("fullName") or "").strip()
    if raw_name:
        addr["fullName"] = raw_name.split()[0]
    raw_phone = str(clean.get("guestPhone") or addr.get("phone") or "").strip()
    digits = re.sub(r"\D", "", raw_phone)
    masked_phone = f"+91 ••••••{digits[-4:]}" if len(digits) >= 4 else ""
    addr["streetLine1"] = ""
    addr["streetLine2"] = ""
    addr["addressLine1"] = ""
    addr["addressLine2"] = ""
    addr["phone"] = masked_phone
    clean["shippingAddress"] = addr
    clean["guestPhone"] = masked_phone
    clean.pop("customerEmail", None)
    clean.pop("email", None)
    clean.pop("guestEmail", None)
    return clean


@app.get("/api/orders/track/{query}")
async def track_order_public(query: str, request: Request):
    clean_q = query.strip()
    if len(clean_q) < 4:
        raise HTTPException(
            status_code=400,
            detail="Please enter at least 4 characters of your exact Order ID, Delivery Bill ID, or Phone number.",
        )
    regex_q = re.compile(f"^{re.escape(clean_q)}$", re.IGNORECASE)

    # Match exact orderNumber, billId, consignmentId, trackingNumber, or phone (no partial wildcard enumeration)
    filter_query = {
        "$or": [
            {"orderNumber": {"$regex": regex_q}},
            {"billId": {"$regex": regex_q}},
            {"consignmentId": {"$regex": regex_q}},
            {"trackingNumber": {"$regex": regex_q}},
            {"guestPhone": clean_q},
            {"shippingAddress.phone": clean_q},
            {"id": clean_q},
        ]
    }
    
    order = await orders_col.find_one(filter_query)
    if not order and not clean_q.upper().startswith("VP-"):
        # Try with VP- prefix
        order = await orders_col.find_one({
            "$or": [
                {"orderNumber": f"VP-{clean_q.upper()}"},
                {"billId": f"VP-BILL-2026-{clean_q.upper()}"},
                {"consignmentId": f"VP-PKG-{clean_q.upper()}"},
            ]
        })
        
    if not order:
        raise HTTPException(
            status_code=404,
            detail="No consecrated order found matching this tracking reference. Please verify your Order Number or Delivery Bill ID."
        )

    auth_payload = _extract_optional_auth_payload(request)
    if _is_order_owner_or_admin(order, auth_payload):
        return {"success": True, "order": clean_mongo_doc(order)}
    return {"success": True, "order": _redact_order_pii(order)}


@app.get("/api/orders/{order_number}")
async def get_order_by_number(order_number: str, request: Request):
    auth_payload = _extract_optional_auth_payload(request)
    if not auth_payload:
        raise HTTPException(status_code=401, detail="Authentication required to view order details.")
    order = await orders_col.find_one({"$or": [{"orderNumber": order_number}, {"id": order_number}]})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if not _is_order_owner_or_admin(order, auth_payload):
        raise HTTPException(status_code=403, detail="Access denied for this order.")
    return {"order": clean_mongo_doc(order)}


async def _reprice_direct_order_items(raw_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Recompute all directly-submitted order item prices authoritatively from MongoDB."""
    ID_ALIASES = {
        "prod-cow-ghee-havan-cups": "prod-havan-cups",
        "prod-loban-dhoop": "prod-charcoal-dhoop",
        "prod-kannauj-attar": "prod-kannauj-gulab-attar",
        "prod-gangajal-brass-lota": "prod-solid-brass-diya",
    }
    repriced: List[Dict[str, Any]] = []
    for raw in (raw_items or [])[:50]:
        if not isinstance(raw, dict):
            continue
        # Skip client-injected free gifts; qualified gifts are added server-side from offer/tier rules
        if raw.get("isGiftItem") or raw.get("isAutomatedGift"):
            continue

        qty = max(1, min(99, int(raw.get("quantity") or 1)))

        # 1. Fixed-price Permanent Bundle Offer
        if raw.get("isPureCombo") and raw.get("permanentOfferId"):
            offer = await permanent_offers_col.find_one({"id": str(raw["permanentOfferId"])})
            if not offer or offer.get("isEnabled") is False:
                raise HTTPException(status_code=400, detail="Selected bundle offer is no longer available.")
            req_count = max(1, int(offer.get("requiredCount") or 3))
            combo_items = raw.get("comboItems") or []
            if len(combo_items) != req_count:
                raise HTTPException(status_code=400, detail=f"Bundle requires exactly {req_count} qualifying items.")
            bundle_price = max(1.0, float(offer.get("bundlePrice") or 999))
            item_copy = dict(raw)
            item_copy["quantity"] = qty
            item_copy["price"] = bundle_price
            item_copy["total"] = round(bundle_price * qty, 2)
            if isinstance(item_copy.get("variant"), dict):
                item_copy["variant"] = {**item_copy["variant"], "price": bundle_price}
            repriced.append(item_copy)
            continue

        # 2. Standard / Subscription Product Item
        raw_pid = raw.get("productId") or (raw.get("product") or {}).get("id")
        if not raw_pid:
            raise HTTPException(status_code=400, detail="Invalid order item: missing product reference.")
        canonical_id = ID_ALIASES.get(str(raw_pid), str(raw_pid))
        product = await products_col.find_one({"$or": [{"id": canonical_id}, {"slug": canonical_id}]})
        if not product:
            raise HTTPException(status_code=404, detail=f"Product '{raw_pid}' no longer exists in catalog.")

        variants = product.get("variants") or []
        req_vid = raw.get("variantId") or (raw.get("variant") or {}).get("id")
        variant = next((v for v in variants if v.get("id") == req_vid), None) or (variants[0] if variants else None)
        base_price = float(variant.get("price", product.get("price", 299)) if variant else product.get("price", 299))
        is_sub = bool(raw.get("isSubscription") or str(raw.get("purchaseType") or "").upper() == "SUBSCRIPTION")
        unit_price = max(1.0, float(round(base_price * 0.85))) if is_sub else base_price

        image = (
            (product.get("images") or [{}])[0].get("url")
            or raw.get("image")
            or "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80"
        )
        repriced.append({
            "id": raw.get("id") or f"itm-{uuid.uuid4().hex[:8]}",
            "productId": product.get("id"),
            "variantId": variant.get("id") if variant else None,
            "title": product.get("title"),
            "variantTitle": (variant.get("title") if variant else None) or raw.get("variantTitle") or "Standard Pack",
            "price": unit_price,
            "image": image,
            "quantity": qty,
            "total": round(unit_price * qty, 2),
            "purchaseType": "SUBSCRIPTION" if is_sub else "ONE_TIME",
            "isSubscription": is_sub,
            "cadenceDays": int(raw.get("cadenceDays") or 30) if is_sub else None,
            "product": {
                "id": product.get("id"),
                "slug": product.get("slug"),
                "title": product.get("title"),
                "images": [{"url": image}],
            },
            "variant": {
                "id": variant.get("id") if variant else None,
                "title": (variant.get("title") if variant else None) or "Standard Pack",
                "price": unit_price,
                "image": image,
            },
        })
    return repriced


@app.post("/api/checkout")
@app.post("/api/orders")
async def create_order(request: Request, order_data: Dict[str, Any] = Body(...)):
    order_data.pop("_id", None)
    auth_payload = _extract_optional_auth_payload(request)

    # Strictly validate contact email, phone, and Indian shipping address + PIN code
    raw_email = order_data.get("email") or (order_data.get("shippingAddress") or {}).get("email") or (auth_payload.get("email") if auth_payload else "")
    validated_email = _validate_perfect_email(raw_email, required=True)
    raw_phone = order_data.get("phone") or (order_data.get("shippingAddress") or {}).get("phone") or ""
    formatted_phone, phone_digits = _validate_indian_phone(raw_phone, required=True)
    validated_address = _validate_shipping_address(order_data.get("shippingAddress") or {}, fallback_phone=formatted_phone)
    validated_address["email"] = validated_email
    order_data["email"] = validated_email
    order_data["phone"] = formatted_phone
    order_data["guestPhone"] = formatted_phone
    order_data["shippingAddress"] = validated_address

    now = datetime.now(timezone.utc).isoformat()
    order_num = f"VP-{datetime.now().strftime('%Y%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    # If items missing or empty, resolve from cart in MongoDB; otherwise reprice every direct item server-side
    resolved_cart = None
    tiers = await get_automated_tiers()
    if not order_data.get("items") or len(order_data.get("items", [])) == 0:
        cart = None
        if order_data.get("cartId"):
            cart = await carts_col.find_one({"id": order_data["cartId"]})
        if not cart and order_data.get("guestToken"):
            cart = await carts_col.find_one({"guestToken": order_data["guestToken"]})

        if cart and cart.get("items"):
            sanitized_items, _ = sanitize_cart_items(cart["items"])
            if not sanitized_items:
                await carts_col.update_one(
                    {"_id": cart["_id"]},
                    {"$set": {"items": [], "updatedAt": now}},
                )
                raise HTTPException(
                    status_code=400,
                    detail="Free promotional gifts cannot be ordered without purchasing the qualifying offer products.",
                )
            cart["items"] = sanitized_items
            order_data["items"] = sanitized_items
            coupon = None
            if cart.get("couponCode"):
                coupon = await coupons_col.find_one({"code": cart["couponCode"].upper(), "isActive": True})
            totals = compute_cart_totals(cart, coupon, automated_tiers=tiers)
            order_data["subtotal"] = totals["subtotal"]
            order_data["discountTotal"] = totals["discountTotal"]
            order_data["shippingTotal"] = totals["shippingTotal"]
            order_data["total"] = totals["grandTotal"]
            order_data["appliedCoupon"] = cart.get("couponCode")
            resolved_cart = cart
    else:
        repriced_items = await _reprice_direct_order_items(order_data.get("items") or [])
        reconciled_items, _ = reconcile_automated_gifts_with_tiers(repriced_items, tiers)
        req_coupon_code = (order_data.get("appliedCoupon") or order_data.get("couponCode") or "").strip().upper()
        coupon = None
        if req_coupon_code:
            coupon = await coupons_col.find_one({"code": req_coupon_code, "isActive": True})
        synthetic_cart = {"items": reconciled_items, "couponCode": coupon.get("code") if coupon else None}
        totals = compute_cart_totals(synthetic_cart, coupon, automated_tiers=tiers)
        order_data["items"] = reconciled_items
        order_data["subtotal"] = totals["subtotal"]
        order_data["discountTotal"] = totals["discountTotal"]
        order_data["shippingTotal"] = totals["shippingTotal"]
        order_data["total"] = totals["grandTotal"]
        order_data["appliedCoupon"] = coupon.get("code") if coupon else None

    # Strictly enforce that an order must contain qualifying paid items (prevents ordering only ₹0 free gifts)
    sanitized_order_items, _ = sanitize_cart_items(order_data.get("items") or [])
    order_data["items"] = sanitized_order_items
    has_paid_item = any(
        not it.get("isGiftItem") and float(it.get("price") or ((it.get("variant") or {}).get("price") or 0)) > 0
        for it in sanitized_order_items
    )
    if not sanitized_order_items or not has_paid_item or float(order_data.get("total") or 0) <= 0:
        raise HTTPException(
            status_code=400,
            detail="Promotional free gifts can only be ordered together with qualifying paid combo items.",
        )

    if resolved_cart:
        if resolved_cart.get("couponCode"):
            await coupons_col.update_one(
                {"code": resolved_cart["couponCode"].upper()},
                {"$inc": {"usageCount": 1}},
            )
        # Clear the cart items once order validation succeeds
        await carts_col.update_one(
            {"_id": resolved_cart["_id"]},
            {"$set": {"items": [], "couponCode": None, "updatedAt": now}},
        )

    order_data["id"] = f"ord-{uuid.uuid4().hex[:8]}"
    order_data["orderNumber"] = order_num
    order_data["createdAt"] = now
    order_data["status"] = order_data.get("status", "PAID")
    order_data["fulfillmentStatus"] = order_data.get("fulfillmentStatus", "PROCESSING")

    # Link order only to the authenticated devotee account (never trust unauthenticated userId spoofing)
    cust_email = validated_email
    user = None
    if auth_payload and auth_payload.get("id"):
        user = await users_col.find_one({"id": auth_payload["id"]})
        if user:
            order_data["userId"] = user["id"]
    elif not auth_payload:
        order_data.pop("userId", None)

    order_data["customerEmail"] = cust_email or (user.get("email") if user else "")

    # Save to MongoDB
    await orders_col.insert_one(order_data)

    # Record Payment Transaction in MongoDB
    payment_record = {
        "id": f"pay-{uuid.uuid4().hex[:8]}",
        "orderNumber": order_num,
        "amount": order_data.get("total", 0),
        "currency": "INR",
        "method": order_data.get("paymentMethod", "UPI"),
        "gateway": "Razorpay" if order_data.get("paymentMethod") != "COD" else "Cash On Delivery",
        "gatewayRef": f"pay_{uuid.uuid4().hex[:12]}",
        "customerEmail": order_data.get("shippingAddress", {}).get("email") or order_data.get("email", ""),
        "customerPhone": order_data.get("shippingAddress", {}).get("phone") or order_data.get("phone", ""),
        "status": "CAPTURED" if order_data.get("paymentMethod") != "COD" else "PENDING_DELIVERY",
        "createdAt": now,
    }
    await payments_col.insert_one(payment_record)

    # Decrement inventory stock in MongoDB & create active Subscriptions if subscribed
    items = order_data.get("items", [])
    for itm in items:
        qty = max(1, min(999, int(itm.get("quantity") or 1)))
        if itm.get("isPureCombo") and itm.get("comboItems"):
            for sub in itm.get("comboItems") or []:
                sub_pid = sub.get("productId")
                if sub_pid:
                    await products_col.update_one(
                        {"id": sub_pid},
                        {"$inc": {"inventoryQuantity": -qty, "totalSold": qty}},
                    )
            continue
        p_id = itm.get("productId")
        if p_id:
            await products_col.update_one(
                {"id": p_id},
                {"$inc": {"inventoryQuantity": -qty, "totalSold": qty}},
            )
        if itm.get("isSubscription") or itm.get("purchaseType") == "SUBSCRIPTION":
            cadence_days = max(7, int(itm.get("cadenceDays") or 30))
            next_refill = (datetime.now(timezone.utc) + timedelta(days=cadence_days)).isoformat()
            sub_doc = {
                "id": f"sub-{uuid.uuid4().hex[:8]}",
                "userId": user.get("id") if user else order_data.get("userId") or "",
                "customerEmail": order_data.get("customerEmail", ""),
                "customerPhone": order_data.get("shippingAddress", {}).get("phone") or order_data.get("phone", ""),
                "orderNumber": order_num,
                "productId": p_id,
                "variantId": itm.get("variantId") or "",
                "title": itm.get("title") or (itm.get("product") or {}).get("title") or "Sacred Refill Pack",
                "variantTitle": itm.get("variantTitle") or (itm.get("variant") or {}).get("title") or "Standard Pack",
                "image": itm.get("image") or "",
                "price": float(itm.get("price") or 0),
                "quantity": int(qty),
                "cadenceDays": cadence_days,
                "nextRefillDate": next_refill,
                "status": "ACTIVE",
                "createdAt": now,
                "updatedAt": now,
            }
            await subscriptions_col.insert_one(sub_doc)

    created_order = await orders_col.find_one({"orderNumber": order_num})
    clean_order = clean_mongo_doc(created_order)

    # Link order to Devotee Account and log activity
    if user:
        await users_col.update_one(
            {"id": user["id"]},
            {
                "$push": {"orders": clean_order},
                "$set": {
                    "shippingAddress": order_data.get("shippingAddress") or user.get("shippingAddress"),
                    "updatedAt": now,
                }
            }
        )
        await log_user_activity(
            user["id"],
            user["email"],
            "ORDER_PLACED",
            f"Devotee placed order {order_num} for ₹{order_data.get('total', 0)} ({len(items)} items)",
            {"orderNumber": order_num, "amount": order_data.get("total", 0), "status": order_data.get("status")}
        )

    return {
        "success": True,
        "data": {"order": clean_order},
        "order": clean_order,
    }


@app.patch("/api/admin/orders/{order_id}")
@app.put("/api/admin/orders/{order_id}")
@app.put("/api/admin/orders/{order_id}/status")
async def update_order_status(order_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    now = datetime.now(timezone.utc).isoformat()
    year = datetime.now().strftime("%Y")

    existing_order = await orders_col.find_one({"$or": [{"id": order_id}, {"orderNumber": order_id}]})
    if not existing_order:
        raise HTTPException(status_code=404, detail="Order not found")

    updates = {}
    if "status" in payload:
        updates["status"] = payload["status"]
    if "fulfillmentStatus" in payload:
        updates["fulfillmentStatus"] = payload["fulfillmentStatus"]
    if "trackingNumber" in payload:
        updates["trackingNumber"] = payload["trackingNumber"]
    if "shippingCourier" in payload:
        updates["shippingCourier"] = payload["shippingCourier"]
        updates["courier"] = payload["shippingCourier"]
    if "courier" in payload:
        updates["courier"] = payload["courier"]
        updates["shippingCourier"] = payload["courier"]

    # When order is accepted or moved to PROCESSING/SHIPPED/PAID, generate Bill & Consignment ID for delivery attachment
    should_gen_bill = (
        payload.get("generateBill")
        or payload.get("status") in ("PROCESSING", "SHIPPED", "CONFIRMED", "ACCEPTED", "PAID")
    )
    bill_id = payload.get("billId") or existing_order.get("billId")
    if not bill_id and should_gen_bill:
        short_ref = (existing_order.get("orderNumber") or uuid.uuid4().hex[:6]).replace("VP-", "").replace("-", "")
        bill_id = f"VP-BILL-{year}-{short_ref[-5:].upper()}"
        updates["billId"] = bill_id
        updates["billGeneratedAt"] = now
        updates["acceptedAt"] = now
    elif "billId" in payload:
        updates["billId"] = payload["billId"]

    consignment_id = payload.get("consignmentId") or existing_order.get("consignmentId")
    if not consignment_id and (bill_id or should_gen_bill):
        consignment_id = f"VP-PKG-{uuid.uuid4().hex[:8].upper()}"
        updates["consignmentId"] = consignment_id
    elif "consignmentId" in payload:
        updates["consignmentId"] = payload["consignmentId"]

    # Auto assign courier tracking if order is being shipped/processed and none assigned yet
    if not existing_order.get("trackingNumber") and not payload.get("trackingNumber") and should_gen_bill:
        updates["trackingNumber"] = f"DELH-VP-{uuid.uuid4().hex[:8].upper()}"
        if not existing_order.get("shippingCourier") and not payload.get("shippingCourier"):
            updates["shippingCourier"] = "Delhivery Express"
            updates["courier"] = "Delhivery Express"

    if "deliveryNotes" in payload:
        updates["deliveryNotes"] = payload["deliveryNotes"]

    updates["updatedAt"] = now

    await orders_col.update_one(
        {"_id": existing_order["_id"]},
        {"$set": updates},
    )

    updated = await orders_col.find_one({"_id": existing_order["_id"]})
    return {"success": True, "message": "Order updated successfully with delivery credentials", "order": clean_mongo_doc(updated)}


@app.post("/api/admin/orders/{order_id}/accept")
async def accept_order_and_generate_bill(order_id: str, payload: Dict[str, Any] = Body(default={}), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Convenience endpoint to accept an order and generate an attachable delivery bill"""
    accept_payload = {
        "status": "PROCESSING",
        "fulfillmentStatus": "PROCESSING",
        "generateBill": True,
        **payload,
    }
    return await update_order_status(order_id, accept_payload, admin=admin)


@app.post("/api/admin/orders/batch-accept")
async def batch_accept_orders(payload: Dict[str, Any] = Body(default={}), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Accept multiple or all orders at once and generate delivery bills, parcel box IDs, and tracking numbers"""
    order_ids = payload.get("orderIds")  # Optional list of specific IDs
    target_status = payload.get("status", "PROCESSING")
    shipping_courier = payload.get("shippingCourier", "Delhivery Express")
    now = datetime.now(timezone.utc).isoformat()
    year = datetime.now().strftime("%Y")

    query = {}
    if order_ids and len(order_ids) > 0:
        query = {"$or": [{"id": {"$in": order_ids}}, {"orderNumber": {"$in": order_ids}}]}
    else:
        # If no specific IDs provided, accept all orders not yet cancelled
        status_filter = payload.get("filterStatus")
        if status_filter and status_filter != "ALL":
            query["status"] = status_filter
        else:
            query["status"] = {"$ne": "CANCELLED"}

    cursor = orders_col.find(query)
    orders = await cursor.to_list(length=500)

    updated_orders = []
    for order in orders:
        updates = {
            "status": target_status,
            "fulfillmentStatus": target_status,
            "shippingCourier": order.get("shippingCourier") or shipping_courier,
            "courier": order.get("shippingCourier") or shipping_courier,
            "updatedAt": now,
        }

        # Ensure billId
        short_ref = (order.get("orderNumber") or uuid.uuid4().hex[:6]).replace("VP-", "").replace("-", "")
        bill_id = order.get("billId") or f"VP-BILL-{year}-{short_ref[-5:].upper()}"
        updates["billId"] = bill_id
        if not order.get("billGeneratedAt"):
            updates["billGeneratedAt"] = now
        if not order.get("acceptedAt"):
            updates["acceptedAt"] = now

        # Ensure consignmentId
        consignment_id = order.get("consignmentId") or f"VP-PKG-{uuid.uuid4().hex[:8].upper()}"
        updates["consignmentId"] = consignment_id

        # Ensure trackingNumber
        tracking_num = order.get("trackingNumber")
        if not tracking_num or tracking_num.startswith("TRK-"):
            tracking_num = f"DELH-VP-{uuid.uuid4().hex[:8].upper()}"
            updates["trackingNumber"] = tracking_num

        await orders_col.update_one({"_id": order["_id"]}, {"$set": updates})
        updated_doc = await orders_col.find_one({"_id": order["_id"]})
        if updated_doc:
            updated_orders.append(clean_mongo_doc(updated_doc))

    return {
        "success": True,
        "message": f"Successfully accepted {len(updated_orders)} orders and generated delivery bills",
        "orders": updated_orders,
        "count": len(updated_orders),
    }


@app.post("/api/admin/orders/{order_id}/whatsapp-dispatch")
async def log_whatsapp_dispatch(order_id: str, payload: Dict[str, Any] = Body(default={}), admin: Dict[str, Any] = Depends(require_admin_user)):
    """Logs WhatsApp dispatch notification to activity log and updates order with dispatch history"""
    order = await orders_col.find_one({"$or": [{"id": order_id}, {"orderNumber": order_id}]})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    now = datetime.now(timezone.utc).isoformat()
    phone = payload.get("phone") or order.get("guestPhone") or (order.get("shippingAddress") or {}).get("phone") or ""

    await orders_col.update_one(
        {"_id": order["_id"]},
        {"$set": {"whatsappNotifiedAt": now, "whatsappRecipient": phone}}
    )

    cust_email = order.get("guestEmail") or (order.get("shippingAddress") or {}).get("email") or ""
    user_id = order.get("userId") or str(order.get("_id"))
    await log_user_activity(
        user_id,
        cust_email,
        "WHATSAPP_DISPATCH_SENT",
        f"WhatsApp dispatch update sent to devotee {phone} for order {order.get('orderNumber')}",
        {"orderNumber": order.get("orderNumber"), "phone": phone, "timestamp": now}
    )

    return {
        "success": True,
        "message": f"WhatsApp dispatch notification logged for order {order.get('orderNumber')}",
        "whatsappNotifiedAt": now,
        "recipientPhone": phone,
    }


# ==============================================================================
# Payments Audit API
# ==============================================================================
@app.get("/api/admin/payments")
async def get_payments(limit: int = 50, admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = payments_col.find({}).sort("createdAt", -1).limit(limit)
    payments = await cursor.to_list(length=limit)

    # If payments empty, generate from orders
    if not payments:
        orders = await orders_col.find({}).to_list(length=50)
        for o in orders:
            p_doc = {
                "id": f"pay-{uuid.uuid4().hex[:8]}",
                "orderNumber": o.get("orderNumber"),
                "amount": o.get("total", 0),
                "currency": "INR",
                "method": o.get("paymentMethod", "UPI"),
                "gateway": "Razorpay" if o.get("paymentMethod") != "COD" else "Cash On Delivery",
                "gatewayRef": f"pay_{uuid.uuid4().hex[:12]}",
                "customerEmail": o.get("shippingAddress", {}).get("email", "devotee@vedapavitra.com"),
                "customerPhone": o.get("shippingAddress", {}).get("phone", "+91 98765 43210"),
                "status": "CAPTURED",
                "createdAt": o.get("createdAt", datetime.now(timezone.utc).isoformat()),
            }
            await payments_col.insert_one(p_doc)
            payments.append(p_doc)

    return {"payments": clean_mongo_docs(payments), "total": len(payments)}


# ==============================================================================
# Promotions API
# ==============================================================================
@app.get("/api/promotions")
async def get_promotions():
    cursor = coupons_col.find({})
    items = await cursor.to_list(length=100)
    return {"success": True, "coupons": clean_mongo_docs(items)}


@app.get("/api/admin/promotions")
@app.get("/api/admin/promotions/list")
async def get_admin_promotions(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_promotions()


@app.post("/api/admin/promotions")
async def create_promotion(data: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    code = (data.get("code") or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Coupon code is required")
    existing = await coupons_col.find_one({"code": code})
    if existing:
        raise HTTPException(status_code=400, detail=f"Coupon code {code} already exists")
    new_id = f"cpn-{uuid.uuid4().hex[:8]}"
    doc = {
        "id": new_id,
        "code": code,
        "discountType": (data.get("discountType") or data.get("type") or "PERCENTAGE").upper(),
        "value": max(0, float(data.get("value") or 0)),
        "minCartValue": max(0, float(data.get("minCartValue") or data.get("minOrderValue") or 0)),
        "maxDiscount": max(0, float(data.get("maxDiscount") or 0)),
        "description": (data.get("description") or "").strip(),
        "isActive": bool(data.get("isActive", True)),
        "usageCount": 0,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    await coupons_col.insert_one(doc)
    created = await coupons_col.find_one({"id": new_id})
    if doc.get("isActive", True):
        asyncio.create_task(
            notify_subscribers_of_addition(
                event_type="NEW_OFFER",
                title=doc.get("description") or f"Special Offer Code: {code}",
                subtitle=f"Use coupon code {code} on your next VedaPavitra order.",
                relative_path="/collections/bestsellers",
                coupon_code=code,
            )
        )
    return {"success": True, "coupon": clean_mongo_doc(created)}


@app.put("/api/admin/promotions/{coupon_id}")
async def update_admin_promotion(
    coupon_id: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    existing = await coupons_col.find_one({"$or": [{"id": coupon_id}, {"code": coupon_id.upper()}]})
    if not existing:
        raise HTTPException(status_code=404, detail="Coupon not found")

    code = (payload.get("code") or existing.get("code") or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Coupon code cannot be empty")
    if code != existing.get("code"):
        dup = await coupons_col.find_one({"code": code, "id": {"$ne": existing.get("id")}})
        if dup:
            raise HTTPException(status_code=400, detail=f"Another coupon with code {code} already exists")

    updates = {
        "code": code,
        "discountType": (payload.get("discountType") or existing.get("discountType") or "PERCENTAGE").upper(),
        "value": max(0, float(payload.get("value", existing.get("value", 0)))),
        "minCartValue": max(0, float(payload.get("minCartValue", existing.get("minCartValue", 0)) or 0)),
        "maxDiscount": max(0, float(payload.get("maxDiscount", existing.get("maxDiscount", 0)) or 0)),
        "description": (payload.get("description") if "description" in payload else existing.get("description", "")).strip(),
        "isActive": bool(payload.get("isActive", existing.get("isActive", True))),
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    await coupons_col.update_one({"_id": existing["_id"]}, {"$set": updates})
    updated = await coupons_col.find_one({"_id": existing["_id"]})
    return {"success": True, "coupon": clean_mongo_doc(updated)}


@app.delete("/api/admin/promotions/{coupon_id}")
async def delete_admin_promotion(coupon_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await coupons_col.delete_one({"$or": [{"id": coupon_id}, {"code": coupon_id.upper()}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Coupon not found")
    return {"success": True, "message": "Coupon deleted successfully"}


# ==============================================================================
# Automated Free Gift Tiers & Shipping Rules API (CRUD, Toggle, Delete)
# ==============================================================================
DEFAULT_AUTOMATED_TIERS = [
    {
        "id": "tier-free-gift-1",
        "tierType": "FREE_GIFT",
        "badgeLabel": "Tier 1 Gift",
        "title": "Royal Mysore Sandalwood Discovery Trial Pack",
        "giftProductId": "prod-mysore-sandalwood",
        "giftImageUrl": "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=400&q=80",
        "minSpend": 599,
        "flatFee": 0,
        "statusLabel": "Auto-Injected",
        "isEnabled": True,
    },
    {
        "id": "tier-free-shipping",
        "tierType": "FREE_SHIPPING",
        "badgeLabel": "Free Shipping Rule",
        "title": "100% Free Express Delivery",
        "giftProductId": "",
        "giftImageUrl": "",
        "minSpend": 499,
        "flatFee": 50,
        "statusLabel": "Pan-India",
        "isEnabled": True,
    },
]


async def get_automated_tiers() -> List[Dict[str, Any]]:
    doc = await settings_col.find_one({"id": "automated_gift_tiers"})
    if not doc or not isinstance(doc.get("tiers"), list):
        seed_doc = {
            "id": "automated_gift_tiers",
            "tiers": [dict(t) for t in DEFAULT_AUTOMATED_TIERS],
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        await settings_col.update_one({"id": "automated_gift_tiers"}, {"$set": seed_doc}, upsert=True)
        return [dict(t) for t in DEFAULT_AUTOMATED_TIERS]
    return clean_mongo_value(doc["tiers"])


async def save_automated_tiers(tiers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    await settings_col.update_one(
        {"id": "automated_gift_tiers"},
        {"$set": {"id": "automated_gift_tiers", "tiers": tiers, "updatedAt": datetime.now(timezone.utc).isoformat()}},
        upsert=True,
    )
    return clean_mongo_value(tiers)


@app.get("/api/automated-tiers")
async def get_public_automated_tiers():
    tiers = await get_automated_tiers()
    return {"success": True, "tiers": [t for t in tiers if t.get("isEnabled") is not False]}


@app.get("/api/admin/automated-tiers")
async def get_admin_automated_tiers(admin: Dict[str, Any] = Depends(require_admin_user)):
    tiers = await get_automated_tiers()
    return {"success": True, "tiers": tiers}


@app.post("/api/admin/automated-tiers")
async def create_admin_automated_tier(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    tiers = await get_automated_tiers()
    tier_type = (payload.get("tierType") or "FREE_GIFT").upper()
    new_tier = {
        "id": f"tier-{uuid.uuid4().hex[:8]}",
        "tierType": tier_type if tier_type in ("FREE_GIFT", "FREE_SHIPPING") else "FREE_GIFT",
        "badgeLabel": (payload.get("badgeLabel") or ("Free Shipping Rule" if tier_type == "FREE_SHIPPING" else "Bonus Gift Tier")).strip(),
        "title": (payload.get("title") or "Sacred Automated Reward").strip(),
        "giftProductId": (payload.get("giftProductId") or "").strip(),
        "giftImageUrl": (payload.get("giftImageUrl") or "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=400&q=80").strip(),
        "minSpend": max(1, round(float(payload.get("minSpend") or 499))),
        "flatFee": max(0, round(float(payload.get("flatFee") or 0))),
        "statusLabel": (payload.get("statusLabel") or ("Pan-India" if tier_type == "FREE_SHIPPING" else "Auto-Injected")).strip(),
        "isEnabled": bool(payload.get("isEnabled", True)),
    }
    tiers.append(new_tier)
    await save_automated_tiers(tiers)
    return {"success": True, "tier": new_tier, "tiers": tiers}


@app.put("/api/admin/automated-tiers/{tier_id}")
async def update_admin_automated_tier(
    tier_id: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    tiers = await get_automated_tiers()
    updated_tier = None
    for idx, t in enumerate(tiers):
        if t.get("id") == tier_id:
            tier_type = (payload.get("tierType") or t.get("tierType") or "FREE_GIFT").upper()
            updated_tier = {
                **t,
                "tierType": tier_type if tier_type in ("FREE_GIFT", "FREE_SHIPPING") else "FREE_GIFT",
                "badgeLabel": (payload.get("badgeLabel") or t.get("badgeLabel") or "").strip(),
                "title": (payload.get("title") or t.get("title") or "").strip(),
                "giftProductId": (payload.get("giftProductId") if "giftProductId" in payload else t.get("giftProductId", "")).strip(),
                "giftImageUrl": (payload.get("giftImageUrl") if "giftImageUrl" in payload else t.get("giftImageUrl", "")).strip(),
                "minSpend": max(1, round(float(payload.get("minSpend", t.get("minSpend", 499))))),
                "flatFee": max(0, round(float(payload.get("flatFee", t.get("flatFee", 0))))),
                "statusLabel": (payload.get("statusLabel") or t.get("statusLabel") or "").strip(),
                "isEnabled": bool(payload.get("isEnabled", t.get("isEnabled", True))),
            }
            tiers[idx] = updated_tier
            break
    if not updated_tier:
        raise HTTPException(status_code=404, detail="Automated tier not found")
    await save_automated_tiers(tiers)
    return {"success": True, "tier": updated_tier, "tiers": tiers}


@app.patch("/api/admin/automated-tiers/{tier_id}/toggle")
async def toggle_admin_automated_tier(tier_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    tiers = await get_automated_tiers()
    toggled = None
    for idx, t in enumerate(tiers):
        if t.get("id") == tier_id:
            tiers[idx] = {**t, "isEnabled": not bool(t.get("isEnabled", True))}
            toggled = tiers[idx]
            break
    if not toggled:
        raise HTTPException(status_code=404, detail="Automated tier not found")
    await save_automated_tiers(tiers)
    return {"success": True, "tier": toggled, "tiers": tiers}


@app.delete("/api/admin/automated-tiers/{tier_id}")
async def delete_admin_automated_tier(tier_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    tiers = await get_automated_tiers()
    next_tiers = [t for t in tiers if t.get("id") != tier_id]
    if len(next_tiers) == len(tiers):
        raise HTTPException(status_code=404, detail="Automated tier not found")
    await save_automated_tiers(next_tiers)
    return {"success": True, "tiers": next_tiers, "message": "Automated tier deleted"}


@app.patch("/api/admin/promotions")
async def patch_admin_promotion(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    coupon_id = payload.get("id")
    updates = payload.get("updates", {})
    if not coupon_id:
        raise HTTPException(status_code=400, detail="Coupon ID required")
    if "_id" in updates:
        del updates["_id"]
    res = await coupons_col.update_one(
        {"$or": [{"id": coupon_id}, {"code": coupon_id.upper()}]},
        {"$set": updates}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Coupon not found")
    updated = await coupons_col.find_one({"$or": [{"id": coupon_id}, {"code": coupon_id.upper()}]})
    return {"success": True, "coupon": clean_mongo_doc(updated)}


@app.put("/api/admin/promotions/{code}/toggle")
async def toggle_promotion(code: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    coupon = await coupons_col.find_one({"code": code.upper()})
    if not coupon:
        raise HTTPException(status_code=404, detail="Coupon not found")

    new_state = not coupon.get("isActive", True)
    await coupons_col.update_one({"code": code.upper()}, {"$set": {"isActive": new_state}})
    return {"success": True, "code": code.upper(), "isActive": new_state}


# ==============================================================================
# Reviews, Inquiries, Newsletter & Content
# ==============================================================================
@app.post("/api/reviews/upload")
async def upload_review_media(file: UploadFile = File(...)):
    """Public upload endpoint for customer unboxing photos, unboxing videos, and reviewer profile photos."""
    allowed_images = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"}
    allowed_videos = {".mp4", ".webm", ".mov", ".m4v", ".ogg"}
    orig_name = file.filename or "review_media.jpg"
    ext = os.path.splitext(orig_name)[1].lower()
    if ext not in allowed_images and ext not in allowed_videos:
        raise HTTPException(status_code=400, detail="Unsupported media format. Upload PNG/JPG/WebP or MP4/WebM/MOV.")

    contents = await file.read()
    is_video = ext in allowed_videos
    max_size = (35 if is_video else 10) * 1024 * 1024
    if len(contents) > max_size:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum allowed size of {'35MB' if is_video else '10MB'}.",
        )

    prefix = "rev_video_" if is_video else "rev_img_"
    unique_name = f"{prefix}{uuid.uuid4().hex[:10]}{ext}"
    filepath = os.path.join(UPLOADS_DIR, unique_name)
    with open(filepath, "wb") as f:
        f.write(contents)
    return {
        "success": True,
        "url": f"/uploads/{unique_name}",
        "mediaType": "video" if is_video else "image",
        "filename": unique_name,
    }


@app.get("/api/reviews")
async def get_reviews(productId: Optional[str] = None, limit: int = 50):
    if productId:
        query = {"$or": [{"productId": productId}, {"productSlug": productId}]}
        cursor = reviews_col.find(query).sort("createdAt", -1).limit(limit)
        items = await cursor.to_list(length=limit)
        return {"success": True, "reviews": clean_mongo_docs(items), "total": len(items)}

    cursor = reviews_col.find({}).sort("createdAt", -1).limit(limit)
    items = await cursor.to_list(length=limit)
    if not items:
        for r in DEFAULT_REVIEWS:
            await reviews_col.insert_one(r.copy())
        items = DEFAULT_REVIEWS
    return {"success": True, "reviews": clean_mongo_docs(items), "total": len(items)}


@app.post("/api/reviews")
async def create_customer_review(request: Request, review_data: Dict[str, Any] = Body(...)):
    body_text = (review_data.get("body") or review_data.get("content") or "").strip()
    if not body_text:
        raise HTTPException(status_code=400, detail="Review details are required")

    # Auto-recognize logged-in user identity directly from session/Bearer token
    auth_user_doc = None
    try:
        token = request.cookies.get("vedapavitra_session")
        if not token:
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                token = auth_header[7:].strip()
        if token:
            payload = get_authenticated_user_from_token(token)
            if payload:
                auth_user_doc = await users_col.find_one(
                    {"$or": [{"id": payload.get("id")}, {"email": payload.get("email")}]}
                )
    except Exception:
        auth_user_doc = None

    account_name = ""
    account_avatar = ""
    if auth_user_doc:
        account_name = f"{auth_user_doc.get('firstName', '')} {auth_user_doc.get('lastName', '')}".strip()
        if not account_name:
            account_name = (auth_user_doc.get("email") or auth_user_doc.get("phone") or "").split("@")[0]
        account_avatar = (auth_user_doc.get("avatar") or auth_user_doc.get("profilePhoto") or "").strip()

    reviewer_name = account_name or (review_data.get("reviewerName") or review_data.get("author") or "").strip()
    if not reviewer_name:
        raise HTTPException(status_code=400, detail="Please sign in or provide reviewer identity")

    product_id = (review_data.get("productId") or "").strip()
    product_doc = None
    if product_id:
        product_doc = await products_col.find_one({"$or": [{"id": product_id}, {"slug": product_id}]})

    unboxing_images = [str(u).strip() for u in (review_data.get("unboxingImages") or []) if str(u).strip()]
    primary_img = (review_data.get("imageUrl") or "").strip() or (unboxing_images[0] if unboxing_images else "")
    unboxing_video = (review_data.get("unboxingVideo") or review_data.get("videoUrl") or "").strip()
    reviewer_avatar = account_avatar or (review_data.get("reviewerAvatar") or review_data.get("avatar") or "").strip()

    rating_val = max(1, min(5, int(review_data.get("rating") or 5)))
    now_iso = datetime.now(timezone.utc).isoformat()
    new_id = f"rev-{uuid.uuid4().hex[:8]}"

    doc = {
        "id": new_id,
        "productId": product_doc.get("id") if product_doc else product_id,
        "productSlug": product_doc.get("slug") if product_doc else (review_data.get("productSlug") or ""),
        "productTitle": product_doc.get("title") if product_doc else (review_data.get("productTitle") or review_data.get("productName") or "VedaPavitra Product"),
        "productName": product_doc.get("title") if product_doc else (review_data.get("productName") or review_data.get("productTitle") or "VedaPavitra Product"),
        "reviewerName": reviewer_name,
        "author": reviewer_name,
        "reviewerAvatar": reviewer_avatar,
        "avatar": reviewer_avatar,
        "location": (review_data.get("location") or "India").strip(),
        "rating": rating_val,
        "title": (review_data.get("title") or "").strip() or f"{rating_val}★ Verified Review",
        "body": body_text,
        "content": body_text,
        "imageUrl": primary_img,
        "unboxingImages": unboxing_images,
        "unboxingVideo": unboxing_video,
        "videoUrl": unboxing_video,
        "isVerified": True,
        "verifiedBuyer": True,
        "isVerifiedBuyer": True,
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    await reviews_col.insert_one(doc)

    # Update product's review metrics
    if product_doc:
        prod_revs = await reviews_col.find({"productId": product_doc["id"]}).to_list(length=500)
        if prod_revs:
            avg_rating = round(sum(float(r.get("rating") or 5) for r in prod_revs) / len(prod_revs), 1)
            await products_col.update_one(
                {"_id": product_doc["_id"]},
                {"$set": {"ratingAverage": avg_rating, "ratingCount": len(prod_revs)}},
            )

    created = await reviews_col.find_one({"id": new_id})
    clean_created = clean_mongo_doc(created)
    return {"success": True, "review": clean_created, "data": clean_created}


@app.get("/api/faqs")
async def get_faqs():
    cursor = faqs_col.find({})
    items = await cursor.to_list(length=50)
    return {"faqs": clean_mongo_docs(items)}


@app.get("/api/blogs")
async def get_blogs(all: Optional[bool] = False):
    query = {} if all else {"isPublished": True}
    cursor = blogs_col.find(query).sort("publishedAt", -1)
    items = await cursor.to_list(length=100)
    # If no published blogs found with filter, fallback to all docs
    if not items and not all:
        cursor_all = blogs_col.find({}).sort("publishedAt", -1)
        items = await cursor_all.to_list(length=100)
    return {"blogs": clean_mongo_docs(items)}


@app.get("/api/blogs/{slug}")
async def get_blog_by_slug(slug: str):
    blog = await blogs_col.find_one({"$or": [{"slug": slug}, {"id": slug}]})
    if not blog:
        raise HTTPException(status_code=404, detail="Article not found")
    return {"blog": clean_mongo_doc(blog)}


@app.get("/api/admin/blogs")
async def get_admin_blogs(admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = blogs_col.find({}).sort("publishedAt", -1)
    items = await cursor.to_list(length=100)
    return {"blogs": clean_mongo_docs(items)}


@app.post("/api/admin/blogs")
async def create_blog(data: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    title = (data.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Article title is required")

    raw_slug = (data.get("slug") or "").strip().lower()
    if not raw_slug:
        raw_slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    
    slug = raw_slug
    # Ensure slug uniqueness
    existing = await blogs_col.find_one({"slug": slug})
    if existing:
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"

    new_id = data.get("id") or f"blog-{uuid.uuid4().hex[:8]}"
    now_iso = datetime.now(timezone.utc).isoformat()

    blog_doc = {
        "id": new_id,
        "slug": slug,
        "title": title,
        "excerpt": data.get("excerpt", ""),
        "content": data.get("content", ""),
        "coverImage": data.get("coverImage", "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1200&q=80"),
        "authorName": data.get("authorName", "Pandit Devendra Vidhyalankar"),
        "category": data.get("category", "Vedic Shastras"),
        "tags": data.get("tags") if isinstance(data.get("tags"), list) else [t.strip() for t in str(data.get("tags", "")).split(",") if t.strip()],
        "isPublished": bool(data.get("isPublished", True)),
        "publishedAt": data.get("publishedAt") or now_iso,
        "readingTime": data.get("readingTime", "5 min read"),
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }

    await blogs_col.insert_one(blog_doc)
    created = await blogs_col.find_one({"id": new_id})
    if blog_doc.get("isPublished", True):
        asyncio.create_task(
            notify_subscribers_of_addition(
                event_type="NEW_BLOG",
                title=blog_doc["title"],
                subtitle=blog_doc.get("excerpt") or "",
                relative_path=f"/blogs/{blog_doc['slug']}",
                image_url=blog_doc.get("coverImage") or "",
            )
        )
    return {"success": True, "blog": clean_mongo_doc(created)}


@app.put("/api/admin/blogs/{id_or_slug}")
async def update_blog(id_or_slug: str, data: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    query = {"$or": [{"id": id_or_slug}, {"slug": id_or_slug}]}
    blog = await blogs_col.find_one(query)
    if not blog:
        raise HTTPException(status_code=404, detail="Article not found")

    update_data = {k: v for k, v in data.items() if k not in ["_id", "id"]}
    if "tags" in update_data and not isinstance(update_data["tags"], list):
        update_data["tags"] = [t.strip() for t in str(update_data["tags"]).split(",") if t.strip()]

    update_data["updatedAt"] = datetime.now(timezone.utc).isoformat()

    await blogs_col.update_one(query, {"$set": update_data})
    updated = await blogs_col.find_one(query)
    return {"success": True, "blog": clean_mongo_doc(updated)}


@app.delete("/api/admin/blogs/{id_or_slug}")
async def delete_blog(id_or_slug: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    query = {"$or": [{"id": id_or_slug}, {"slug": id_or_slug}]}
    res = await blogs_col.delete_one(query)
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Article not found")
    return {"success": True, "message": "Article deleted successfully"}


@app.post("/api/newsletter")
async def subscribe_newsletter(data: Dict[str, Any] = Body(...)):
    email = _validate_perfect_email(data.get("email"), required=True)

    now_iso = datetime.now(timezone.utc).isoformat()
    existing = await newsletter_col.find_one({"email": email})
    if existing:
        token = existing.get("unsubscribeToken") or uuid.uuid4().hex
        await newsletter_col.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "status": "ACTIVE",
                    "frequency": "weekly",
                    "unsubscribeToken": token,
                    "resubscribedAt": now_iso,
                }
            },
        )
        if existing.get("status") == "UNSUBSCRIBED":
            await send_community_welcome_email(email, token)
        return {
            "success": True,
            "alreadySubscribed": existing.get("status") != "UNSUBSCRIBED",
            "message": "You are subscribed for weekly digests, new product alerts & offers (code VEDIC10)!",
        }

    token = uuid.uuid4().hex
    await newsletter_col.insert_one({
        "id": f"sub-{uuid.uuid4().hex[:8]}",
        "email": email,
        "status": "ACTIVE",
        "frequency": "weekly",
        "unsubscribeToken": token,
        "subscribedAt": now_iso,
        "lastDigestSentAt": None,
    })

    await send_community_welcome_email(email, token)

    return {
        "success": True,
        "message": "Welcome to the VedaPavitra Community! Weekly digests & new product alerts enabled (use VEDIC10 for 10% off).",
    }


@app.get("/api/newsletter/unsubscribe")
async def unsubscribe_newsletter(token: str = Query("")):
    if not token:
        return HTMLResponse("<h3>Invalid unsubscribe link.</h3>", status_code=400)
    res = await newsletter_col.update_one(
        {"unsubscribeToken": token},
        {"$set": {"status": "UNSUBSCRIBED", "unsubscribedAt": datetime.now(timezone.utc).isoformat()}},
    )
    if res.matched_count == 0:
        return HTMLResponse("<h3>Subscription record not found or already removed.</h3>", status_code=404)
    return HTMLResponse(
        """
        <html><body style="font-family:system-ui,sans-serif;background:#FBF9F5;color:#1E1915;text-align:center;padding:60px 20px;">
          <div style="max-width:460px;margin:0 auto;background:#FFF;border:1px solid #EAE0D0;border-radius:16px;padding:32px;">
            <h2 style="font-family:Georgia,serif;margin:0 0 10px;">Unsubscribed Successfully</h2>
            <p style="color:#6E655E;font-size:14px;line-height:1.6;">You will no longer receive weekly community digests or product alert emails from VedaPavitra.</p>
          </div>
        </body></html>
        """
    )


@app.post("/api/inquiries")
async def create_inquiry(inquiry_data: Dict[str, Any] = Body(...)):
    if inquiry_data.get("email") is not None and str(inquiry_data.get("email")).strip():
        inquiry_data["email"] = _validate_perfect_email(inquiry_data.get("email"), required=True)
    elif str(inquiry_data.get("type") or "").upper() in ("CONTACT", "WHOLESALE"):
        raise HTTPException(status_code=400, detail="A valid email address is required.")
    if inquiry_data.get("phone") is not None and str(inquiry_data.get("phone")).strip():
        fmt_phone, _ = _validate_indian_phone(inquiry_data.get("phone"), required=False)
        inquiry_data["phone"] = fmt_phone
    inquiry_data["id"] = f"inq-{uuid.uuid4().hex[:8]}"
    inquiry_data["status"] = inquiry_data.get("status", "NEW")
    inquiry_data["createdAt"] = datetime.now(timezone.utc).isoformat()
    await inquiries_col.insert_one(inquiry_data)
    created = await inquiries_col.find_one({"id": inquiry_data["id"]})
    return {
        "success": True,
        "message": "Your inquiry has been safely received. Our Seva coordinator will contact you promptly.",
        "inquiry": clean_mongo_doc(created),
    }


@app.get("/api/admin/inquiries")
async def get_admin_inquiries(
    type: Optional[str] = None,
    status: Optional[str] = None,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    query: Dict[str, Any] = {}
    if type and type.lower() != "all":
        # Match case-insensitive regex for wholesale or contact
        query["type"] = {"$regex": f"^{re.escape(type)}$", "$options": "i"}
    if status and status.lower() != "all":
        query["status"] = status.upper()

    cursor = inquiries_col.find(query).sort("createdAt", -1).limit(200)
    items = await cursor.to_list(length=200)
    return {"success": True, "inquiries": clean_mongo_docs(items), "total": len(items)}


@app.patch("/api/admin/inquiries/{inquiry_id}/status")
async def update_inquiry_status(
    inquiry_id: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    new_status = payload.get("status", "RESOLVED").upper()
    notes = payload.get("notes")
    update_fields: Dict[str, Any] = {
        "status": new_status,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    if notes is not None:
        update_fields["adminNotes"] = notes

    res = await inquiries_col.update_one(
        {"$or": [{"id": inquiry_id}, {"_id": inquiry_id}]},
        {"$set": update_fields},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Inquiry not found")

    updated = await inquiries_col.find_one({"$or": [{"id": inquiry_id}, {"_id": inquiry_id}]})
    return {"success": True, "message": "Inquiry status updated", "inquiry": clean_mongo_doc(updated)}


@app.delete("/api/admin/inquiries/{inquiry_id}")
async def delete_inquiry(
    inquiry_id: str,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    res = await inquiries_col.delete_one({"$or": [{"id": inquiry_id}, {"_id": inquiry_id}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Inquiry not found")
    return {"success": True, "message": "Inquiry record deleted successfully"}


@app.get("/api/admin/newsletter")
async def get_admin_newsletter(admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = newsletter_col.find({}).sort("subscribedAt", -1).limit(500)
    items = await cursor.to_list(length=500)
    logs_cursor = email_logs_col.find({}).sort("sentAt", -1).limit(60)
    logs = await logs_cursor.to_list(length=60)
    cfg = await get_newsletter_email_config()
    return {
        "success": True,
        "subscribers": clean_mongo_docs(items),
        "total": len(items),
        "emailLogs": clean_mongo_docs(logs),
        "automation": {
            "smtpConfigured": cfg["configured"],
            "smtpHost": cfg["host"],
            "smtpPort": cfg["port"],
            "smtpUser": cfg["user"],
            "smtpFrom": cfg["fromAddr"],
            "siteBaseUrl": cfg["siteUrl"],
            "hasPassword": bool(cfg["password"]),
            "weeklyDigestEnabled": cfg["weeklyDigestEnabled"],
            "autoNotifyAdditions": cfg["autoNotifyAdditions"],
        },
    }


@app.put("/api/admin/newsletter/settings")
async def update_newsletter_settings(
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    allowed = ["smtpHost", "smtpPort", "smtpUser", "smtpPass", "smtpFrom", "siteBaseUrl", "weeklyDigestEnabled", "autoNotifyAdditions"]
    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    for k in allowed:
        if k in payload:
            if k == "smtpPass" and payload[k] == "":
                continue
            updates[k] = payload[k]

    await settings_col.update_one({"id": "store_settings"}, {"$set": updates}, upsert=True)
    cfg = await get_newsletter_email_config()
    return {
        "success": True,
        "message": "Email automation settings saved",
        "smtpConfigured": cfg["configured"],
    }


@app.post("/api/admin/newsletter/send-digest")
async def trigger_weekly_digest(
    payload: Dict[str, Any] = Body(default={}),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    force_all = bool(payload.get("forceAll", True))
    result = await send_weekly_digest_to_subscribers(force_all=force_all)
    return {"success": True, **result}


@app.post("/api/admin/newsletter/broadcast")
async def send_newsletter_broadcast(
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    subject = (payload.get("subject") or "").strip()
    message = (payload.get("message") or "").strip()
    cta_text = (payload.get("ctaText") or "Explore Storefront").strip()
    cta_path = (payload.get("ctaPath") or "/").strip()
    if not subject or not message:
        raise HTTPException(status_code=400, detail="Subject and message are required")
    result = await send_custom_community_broadcast(subject, message, cta_text, cta_path)
    return {"success": True, **result}


@app.delete("/api/admin/newsletter/{identifier}")
async def delete_newsletter_subscriber(
    identifier: str,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    res = await newsletter_col.delete_one({"$or": [{"email": identifier.lower()}, {"id": identifier}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Subscriber not found")
    return {"success": True, "message": "Subscriber removed successfully"}


# ==============================================================================
# Platform Legal & Operational Policies API
# ==============================================================================
@app.get("/api/policies")
async def get_public_policies():
    pol = await policies_col.find_one({"id": "store_policies"})
    if not pol:
        pol = {"id": "store_policies", **DEFAULT_POLICIES}
    return {"success": True, "policies": clean_mongo_doc(pol)}


@app.get("/api/policies/{policy_key}")
async def get_single_policy(policy_key: str):
    pol = await policies_col.find_one({"id": "store_policies"})
    if not pol:
        pol = DEFAULT_POLICIES
    content = pol.get(policy_key, "")
    return {"success": True, "policyKey": policy_key, "content": content}


@app.get("/api/admin/policies")
async def get_admin_policies(admin: Dict[str, Any] = Depends(require_admin_user)):
    pol = await policies_col.find_one({"id": "store_policies"})
    if not pol:
        pol = {"id": "store_policies", **DEFAULT_POLICIES}
        await policies_col.insert_one(pol.copy())
    return {"success": True, "policies": clean_mongo_doc(pol)}


@app.put("/api/admin/policies")
@app.post("/api/admin/policies")
async def update_admin_policies(
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    payload["id"] = "store_policies"
    payload["updatedAt"] = datetime.now(timezone.utc).isoformat()
    if "_id" in payload:
        del payload["_id"]

    await policies_col.update_one({"id": "store_policies"}, {"$set": payload}, upsert=True)
    saved = await policies_col.find_one({"id": "store_policies"})
    return {"success": True, "message": "Policies updated and sanctified successfully", "policies": clean_mongo_doc(saved)}



def sanitize_cart_items(items: List[Dict[str, Any]]) -> tuple[List[Dict[str, Any]], bool]:
    """Ensure free promotional gifts cannot exist unless paired with their full qualifying paid combo items."""
    if not items:
        return [], False

    bundle_paid_counts: Dict[str, int] = {}
    bundle_paid_totals: Dict[str, float] = {}
    bundle_required_counts: Dict[str, int] = {}

    for it in items:
        if it.get("isGiftItem"):
            continue
        price_val = float(it.get("price") or ((it.get("variant") or {}).get("price") or 0))
        qty_val = max(0, int(it.get("quantity") or 0))
        b_id = it.get("bundleId")
        if b_id and price_val > 0 and qty_val > 0:
            bundle_paid_counts[b_id] = bundle_paid_counts.get(b_id, 0) + qty_val
            bundle_paid_totals[b_id] = bundle_paid_totals.get(b_id, 0.0) + (price_val * qty_val)
            req_n = int(it.get("requiredCount") or (len(it.get("comboItems") or []) if it.get("isPureCombo") else 3))
            bundle_required_counts[b_id] = max(1, req_n)

    cleaned: List[Dict[str, Any]] = []
    changed = False

    for it in items:
        price_val = float(it.get("price") or ((it.get("variant") or {}).get("price") or 0))
        qty_val = int(it.get("quantity") or 0)
        if qty_val <= 0:
            changed = True
            continue

        if it.get("isPureCombo"):
            sub_items = it.get("comboItems") or []
            req_n = int(it.get("requiredCount") or len(sub_items) or 3)
            if price_val <= 0 or len(sub_items) < req_n:
                changed = True
                continue
            cleaned.append(it)
            continue

        if it.get("isGiftItem"):
            b_id = it.get("bundleId")
            req_n = bundle_required_counts.get(b_id or "", 3)
            if (
                b_id
                and bundle_paid_counts.get(b_id, 0) >= req_n
                and bundle_paid_totals.get(b_id, 0.0) > 0
            ):
                cleaned.append(it)
            else:
                changed = True
            continue

        if price_val <= 0:
            changed = True
            continue

        cleaned.append(it)

    return cleaned, changed


def compute_cart_totals(
    cart_doc: Dict[str, Any],
    coupon: Optional[Dict[str, Any]] = None,
    automated_tiers: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    items = cart_doc.get("items", [])
    subtotal = sum(
        float(item.get("price") or 0) * max(0, int(item.get("quantity") or 1))
        for item in items
        if not item.get("isGiftItem")
    )

    discount_total = 0
    if coupon and subtotal > 0:
        c_type = (coupon.get("discountType") or coupon.get("type") or "PERCENTAGE").upper()
        c_val = float(coupon.get("value") or 0)
        min_order = float(coupon.get("minCartValue") or coupon.get("minOrderValue") or 0)
        max_disc = float(coupon.get("maxDiscount") or 0)
        if subtotal >= min_order:
            if c_type == "PERCENTAGE":
                raw_disc = round((subtotal * c_val) / 100)
                discount_total = min(raw_disc, max_disc) if max_disc > 0 else raw_disc
            else:
                discount_total = min(subtotal, c_val)
            discount_total = max(0, round(min(subtotal, discount_total)))

    active_tiers = [t for t in (automated_tiers or []) if t.get("isEnabled") is not False]
    shipping_tiers = sorted(
        [t for t in active_tiers if t.get("tierType") == "FREE_SHIPPING"],
        key=lambda x: float(x.get("minSpend") or 0),
    )
    gift_tiers = sorted(
        [t for t in active_tiers if t.get("tierType") == "FREE_GIFT"],
        key=lambda x: float(x.get("minSpend") or 0),
    )

    shipping_rule = shipping_tiers[0] if shipping_tiers else None
    shipping_threshold = int(round(float(shipping_rule.get("minSpend") or 0))) if shipping_rule else 0
    flat_fee = int(round(float(shipping_rule.get("flatFee") or 0))) if shipping_rule else 0

    if subtotal == 0:
        shipping_total = 0
    elif shipping_rule:
        shipping_total = 0 if subtotal >= shipping_threshold else flat_fee
    else:
        shipping_total = 0

    next_gift_tier = next((t for t in gift_tiers if subtotal < float(t.get("minSpend") or 0)), None)
    top_gift_tier = gift_tiers[0] if gift_tiers else None
    active_gift_threshold = int(round(float((next_gift_tier or top_gift_tier).get("minSpend") or 0))) if (next_gift_tier or top_gift_tier) else 0
    active_gift_title = (next_gift_tier or top_gift_tier or {}).get("title") or ""

    grand_total = max(0, round(subtotal - discount_total + shipping_total))

    return {
        "subtotal": subtotal,
        "discountTotal": discount_total,
        "shippingTotal": shipping_total,
        "taxTotal": 0,
        "grandTotal": grand_total,
        "hasShippingRule": bool(shipping_rule),
        "freeShippingThreshold": shipping_threshold,
        "amountNeededForFreeShipping": max(0, shipping_threshold - subtotal) if shipping_rule else 0,
        "hasGiftRule": bool(gift_tiers),
        "freeGiftThreshold": active_gift_threshold,
        "freeGiftTitle": active_gift_title,
        "amountNeededForGift": max(0, active_gift_threshold - subtotal) if gift_tiers else 0,
    }


def reconcile_automated_gifts_with_tiers(
    items: List[Dict[str, Any]],
    automated_tiers: List[Dict[str, Any]],
) -> tuple[List[Dict[str, Any]], bool]:
    """Attach enabled FREE_GIFT tier rewards when paid subtotal qualifies; strip otherwise."""
    non_auto_items = [it for it in items if not it.get("isAutomatedGift")]
    had_auto_before = len(non_auto_items) != len(items)

    paid_subtotal = sum(
        float(it.get("price") or ((it.get("variant") or {}).get("price") or 0)) * max(0, int(it.get("quantity") or 1))
        for it in non_auto_items
        if not it.get("isGiftItem")
    )

    active_gift_tiers = [
        t for t in automated_tiers
        if t.get("isEnabled") is not False and t.get("tierType") == "FREE_GIFT"
    ]

    qualified_gifts: List[Dict[str, Any]] = []
    if paid_subtotal > 0:
        for t in active_gift_tiers:
            min_spend = float(t.get("minSpend") or 0)
            if paid_subtotal >= min_spend:
                gift_img = t.get("giftImageUrl") or "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=400&q=80"
                gift_title = t.get("title") or "Sacred Free Gift"
                qualified_gifts.append({
                    "id": f"autogift-{t.get('id')}",
                    "productId": t.get("giftProductId") or t.get("id"),
                    "variantId": "auto-gift",
                    "title": gift_title,
                    "variantTitle": f"{t.get('badgeLabel') or 'Gift Tier'} • Orders ₹{int(min_spend)}+",
                    "price": 0,
                    "originalPrice": 0,
                    "image": gift_img,
                    "quantity": 1,
                    "total": 0,
                    "isGiftItem": True,
                    "isAutomatedGift": True,
                    "autoTierId": t.get("id"),
                    "product": {
                        "id": t.get("giftProductId") or t.get("id"),
                        "title": gift_title,
                        "images": [{"url": gift_img}],
                    },
                    "variant": {
                        "id": "auto-gift",
                        "title": f"{t.get('badgeLabel') or 'Gift Tier'} • Orders ₹{int(min_spend)}+",
                        "price": 0,
                        "image": gift_img,
                    },
                })

    next_items = non_auto_items + qualified_gifts
    old_auto_ids = [it.get("id") for it in items if it.get("isAutomatedGift")]
    new_auto_ids = [it.get("id") for it in qualified_gifts]
    changed = had_auto_before != bool(qualified_gifts) or old_auto_ids != new_auto_ids
    return next_items, changed


async def build_cart_response_data(guest_token: str) -> Dict[str, Any]:
    cart = await get_or_create_cart(guest_token)
    tiers = await get_automated_tiers()
    sanitized, ch1 = sanitize_cart_items(cart.get("items") or [])
    reconciled, ch2 = reconcile_automated_gifts_with_tiers(sanitized, tiers)
    if ch1 or ch2:
        await carts_col.update_one(
            {"guestToken": guest_token},
            {"$set": {"items": reconciled, "updatedAt": datetime.now(timezone.utc).isoformat()}},
        )
        cart["items"] = reconciled
    clean_cart = clean_mongo_doc(cart)
    if clean_cart.get("couponCode") and not clean_cart.get("appliedCoupon"):
        clean_cart["appliedCoupon"] = clean_cart.get("couponCode")
    coupon = None
    if clean_cart.get("couponCode"):
        coupon = await coupons_col.find_one({"code": clean_cart["couponCode"].upper(), "isActive": True})
    totals = compute_cart_totals(clean_cart, coupon, automated_tiers=tiers)
    return {"cart": clean_cart, "totals": totals}


async def get_or_create_cart(guest_token: str) -> Dict[str, Any]:
    cart = await carts_col.find_one({"guestToken": guest_token})
    if not cart:
        new_cart = {
            "id": f"cart-{uuid.uuid4().hex[:8]}",
            "guestToken": guest_token,
            "items": [],
            "couponCode": None,
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        await carts_col.insert_one(new_cart)
        cart = await carts_col.find_one({"guestToken": guest_token})
    else:
        sanitized, changed = sanitize_cart_items(cart.get("items") or [])
        if changed:
            await carts_col.update_one(
                {"guestToken": guest_token},
                {"$set": {"items": sanitized, "updatedAt": datetime.now(timezone.utc).isoformat()}},
            )
            cart["items"] = sanitized
    return clean_mongo_doc(cart)


@app.get("/api/cart")
async def get_cart(guestToken: str = Query("gt_guest", alias="guestToken")):
    data = await build_cart_response_data(guestToken)
    return {"success": True, "data": data}


@app.post("/api/cart/items")
async def add_cart_item(data: Dict[str, Any] = Body(...)):
    guest_token = data.get("guestToken", "gt_guest")
    product_id = data.get("productId")
    variant_id = data.get("variantId")
    quantity = max(1, min(99, int(data.get("quantity", 1))))

    ID_ALIASES = {
        "prod-cow-ghee-havan-cups": "prod-havan-cups",
        "prod-loban-dhoop": "prod-charcoal-dhoop",
        "prod-kannauj-attar": "prod-kannauj-gulab-attar",
        "prod-gangajal-brass-lota": "prod-solid-brass-diya",
    }
    canonical_id = ID_ALIASES.get(product_id, product_id)

    product = await products_col.find_one({
        "$or": [
            {"id": canonical_id},
            {"slug": canonical_id},
            {"id": product_id},
            {"slug": product_id},
        ]
    })
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    variant = None
    for v in product.get("variants", []):
        if v.get("id") == variant_id:
            variant = v
            break
    if not variant and product.get("variants"):
        variant = product["variants"][0]

    purchase_type = (data.get("purchaseType") or "ONE_TIME").upper()
    is_subscription = purchase_type == "SUBSCRIPTION"
    cadence_days = int(data.get("cadenceDays") or 30)
    if cadence_days not in (15, 30, 60):
        cadence_days = 30

    cart = await get_or_create_cart(guest_token)
    items = cart.get("items", [])

    existing_idx = None
    for i, it in enumerate(items):
        if (
            it.get("productId") == product.get("id")
            and it.get("variantId") == (variant.get("id") if variant else None)
            and bool(it.get("isSubscription")) == is_subscription
            and int(it.get("cadenceDays") or 30) == cadence_days
        ):
            existing_idx = i
            break

    base_price = float(variant.get("price", product.get("price", 299)) if variant else product.get("price", 299))
    price = max(1, round(base_price * 0.85)) if is_subscription else base_price
    image = (product.get("images", [{}])[0].get("url") if product.get("images") else "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80")
    base_var_title = variant.get("title") if variant else "Standard Pack"
    display_var_title = (
        f"{base_var_title} • Refill Every {cadence_days}d (15% Off)"
        if is_subscription
        else base_var_title
    )

    if existing_idx is not None:
        items[existing_idx]["quantity"] += quantity
        items[existing_idx]["total"] = items[existing_idx]["quantity"] * items[existing_idx]["price"]
    else:
        new_item = {
            "id": f"item-{uuid.uuid4().hex[:8]}",
            "productId": product.get("id"),
            "variantId": variant.get("id") if variant else None,
            "title": product.get("title"),
            "variantTitle": display_var_title,
            "price": price,
            "originalPrice": base_price,
            "image": image,
            "quantity": quantity,
            "total": price * quantity,
            "purchaseType": "SUBSCRIPTION" if is_subscription else "ONE_TIME",
            "isSubscription": is_subscription,
            "cadenceDays": cadence_days if is_subscription else None,
            "subscriptionDiscountPct": 15 if is_subscription else 0,
            "product": {
                "id": product.get("id"),
                "slug": product.get("slug"),
                "title": product.get("title"),
                "images": [{"url": image}],
            },
            "variant": {
                "id": variant.get("id") if variant else None,
                "title": display_var_title,
                "price": price,
                "image": image,
            },
        }
        items.append(new_item)

    await carts_col.update_one(
        {"guestToken": guest_token},
        {"$set": {"items": items, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guest_token)}


@app.patch("/api/cart/items/{item_id}")
async def update_cart_item(item_id: str, data: Dict[str, Any] = Body(...)):
    guest_token = data.get("guestToken", "gt_guest")
    quantity = min(99, int(data.get("quantity", 1)))

    cart = await carts_col.find_one({"guestToken": guest_token})
    if not cart:
        raise HTTPException(status_code=404, detail="Cart not found")

    items = cart.get("items", [])
    target_item = next((it for it in items if it.get("id") == item_id), None)
    if quantity <= 0:
        if target_item and target_item.get("bundleId"):
            target_bundle_id = target_item.get("bundleId")
            items = [it for it in items if it.get("bundleId") != target_bundle_id]
        else:
            items = [it for it in items if it.get("id") != item_id]
    else:
        for it in items:
            if it.get("id") == item_id:
                it["quantity"] = quantity
                unit_p = float(it.get("price") or ((it.get("variant") or {}).get("price") or 0))
                it["total"] = unit_p * quantity
                break

    items, _ = sanitize_cart_items(items)

    await carts_col.update_one(
        {"guestToken": guest_token},
        {"$set": {"items": items, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guest_token)}


@app.delete("/api/cart/items/{item_id}")
async def remove_cart_item(item_id: str, guestToken: str = Query("gt_guest", alias="guestToken")):
    cart = await carts_col.find_one({"guestToken": guestToken})
    if not cart:
        raise HTTPException(status_code=404, detail="Cart not found")

    raw_items = cart.get("items", [])
    target_item = next((it for it in raw_items if it.get("id") == item_id), None)
    if target_item and target_item.get("bundleId"):
        target_bundle_id = target_item.get("bundleId")
        items = [it for it in raw_items if it.get("bundleId") != target_bundle_id]
    else:
        items = [it for it in raw_items if it.get("id") != item_id]
    items, _ = sanitize_cart_items(items)
    await carts_col.update_one(
        {"guestToken": guestToken},
        {"$set": {"items": items, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guestToken)}


@app.post("/api/cart/coupon")
async def apply_coupon(data: Dict[str, Any] = Body(...)):
    guest_token = data.get("guestToken", "gt_guest")
    code = (data.get("code") or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Coupon code is required")

    coupon = await coupons_col.find_one({"code": code, "isActive": True})
    if not coupon:
        raise HTTPException(status_code=400, detail="Invalid or expired coupon code")

    current_data = await build_cart_response_data(guest_token)
    subtotal = float(current_data["totals"].get("subtotal") or 0)
    min_order = float(coupon.get("minCartValue") or coupon.get("minOrderValue") or 0)
    if subtotal < min_order:
        raise HTTPException(
            status_code=400,
            detail=f"Minimum cart subtotal of ₹{int(min_order)} is required for {code}.",
        )

    await carts_col.update_one(
        {"guestToken": guest_token},
        {"$set": {"couponCode": code, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guest_token)}


@app.delete("/api/cart/coupon")
async def remove_coupon(guestToken: str = Query("gt_guest", alias="guestToken")):
    await carts_col.update_one(
        {"guestToken": guestToken},
        {"$set": {"couponCode": None, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guestToken)}


@app.delete("/api/cart")
async def clear_cart(guestToken: str = Query("gt_guest", alias="guestToken")):
    await carts_col.update_one(
        {"guestToken": guestToken},
        {"$set": {"items": [], "couponCode": None, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {"success": True, "data": await build_cart_response_data(guestToken)}


@app.post("/api/cart/bundle")
async def add_cart_bundle(data: Dict[str, Any] = Body(...)):
    """Adds a multi-item consecrated pooja samagri kit as a bundle with collective discount applied"""
    guest_token = data.get("guestToken", "gt_guest")
    bundle_name = data.get("bundleName", "Consecrated Pooja Samagri Kit")
    bundle_id = data.get("bundleId", f"kit-{uuid.uuid4().hex[:6]}")
    discount_percent = float(data.get("discountPercent", 0))
    items_to_add = data.get("items", [])

    if not items_to_add:
        raise HTTPException(status_code=400, detail="No samagri items specified for kit bundle")

    cart = await get_or_create_cart(guest_token)
    cart_items = cart.get("items", [])

    for item in items_to_add:
        product_id = item.get("id") or item.get("productId")
        variant_id = item.get("variantId")
        base_price = float(item.get("price", 299))

        # Calculate bundle-discounted unit price
        discount_factor = (100 - discount_percent) / 100.0 if discount_percent > 0 else 1.0
        bundle_unit_price = max(1, round(base_price * discount_factor))

        item_title = item.get("name") or item.get("title") or "Sacred Samagri Item"
        item_img = item.get("image") or item.get("imageUrl") or "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80"

        new_item = {
            "id": f"bundle-item-{uuid.uuid4().hex[:8]}",
            "productId": product_id,
            "variantId": variant_id,
            "title": f"{item_title} ({bundle_name})",
            "variantTitle": item.get("pack") or f"{int(discount_percent)}% Sacred Kit Savings",
            "price": bundle_unit_price,
            "originalPrice": base_price,
            "image": item_img,
            "quantity": 1,
            "total": bundle_unit_price,
            "isBundleItem": True,
            "bundleName": bundle_name,
            "bundleId": bundle_id,
        }
        cart_items.append(new_item)

    await carts_col.update_one(
        {"guestToken": guest_token},
        {"$set": {"items": cart_items, "updatedAt": datetime.now(timezone.utc).isoformat()}}
    )
    return {
        "success": True,
        "message": f"Complete {bundle_name} added to cart with {int(discount_percent)}% bundle savings!",
        "data": await build_cart_response_data(guest_token),
    }


# ==============================================================================
# FAQs & Ritual Guides API (Public & Admin CRUD)
# ==============================================================================
DEFAULT_FAQS = [
    {
        "id": "faq-1",
        "question": "Why is 100% bambooless agarbatti prescribed in ancient Gandhashastra?",
        "answer": "In Sanatan Dharma and Gandhashastra texts, burning bamboo reed (Vamsha) is prohibited in domestic yajnas and puja because bamboo belongs to the grass family that releases heavy soot and alters sacred elemental vibrations. Our formulations use pure sandalwood, temple flowers, and desi cow dung binders with zero bamboo and zero charcoal.",
        "category": "Ingredients & Vidhi",
        "order": 1,
    },
    {
        "id": "faq-2",
        "question": "How do Panchagavya Cow Ghee Havan Cups perform a mini yajna?",
        "answer": "Each cup is handcrafted using indigenous Gir cow dung, pure A2 ghee, Bhimseni camphor, guggul, and 16 sacred havan herbs. When ignited, it smolders for 15-20 minutes, releasing medicinal aromatic vapors that perform complete Grah Shuddhi and air purification.",
        "category": "Rituals & Usage",
        "order": 2,
    },
    {
        "id": "faq-3",
        "question": "Are your fragrances safe for children, elderly devotees, and pets?",
        "answer": "Yes, absolutely. Standard commercial incense relies on coal dust, toxic potassium nitrate, and synthetic petroleum dip-oils. VedaPavitra is 100% non-toxic, IFRA-certified natural, producing white medicinal smoke that clears sinuses and calms the nervous system.",
        "category": "Health & Purity",
        "order": 3,
    },
    {
        "id": "faq-4",
        "question": "What are your shipping timelines and delivery policies across India?",
        "answer": "We offer Free Shipping across India on all orders above ₹499. Orders placed before 2:00 PM are dispatched the same day via BlueDart / Delhivery Express with delivery in 2-4 business days. Real-time SMS and WhatsApp tracking are provided.",
        "category": "Shipping & Orders",
        "order": 4,
    },
]

@app.get("/api/faqs")
async def get_faqs():
    cursor = faqs_col.find({}).sort("order", 1)
    faqs = await cursor.to_list(length=100)
    if not faqs:
        # Seed defaults
        for f in DEFAULT_FAQS:
            await faqs_col.insert_one(f.copy())
        faqs = DEFAULT_FAQS
    return {"success": True, "faqs": clean_mongo_docs(faqs), "total": len(faqs)}


@app.get("/api/admin/faqs")
async def get_admin_faqs(admin: Dict[str, Any] = Depends(require_admin_user)):
    return await get_faqs()


@app.post("/api/admin/faqs")
async def create_faq(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_id = f"faq-{uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": new_id,
        "question": (payload.get("question") or "").strip(),
        "answer": (payload.get("answer") or "").strip(),
        "category": payload.get("category") or "Rituals & Usage",
        "order": int(payload.get("order", 10)),
        "createdAt": now,
        "updatedAt": now,
    }
    if not doc["question"] or not doc["answer"]:
        raise HTTPException(status_code=400, detail="Question and answer are required")
    await faqs_col.insert_one(doc)
    created = await faqs_col.find_one({"id": new_id})
    return {"success": True, "message": "FAQ created successfully", "faq": clean_mongo_doc(created)}


@app.put("/api/admin/faqs/{faq_id}")
async def update_faq(faq_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    now = datetime.now(timezone.utc).isoformat()
    updates = {}
    if "question" in payload:
        updates["question"] = payload["question"].strip()
    if "answer" in payload:
        updates["answer"] = payload["answer"].strip()
    if "category" in payload:
        updates["category"] = payload["category"]
    if "order" in payload:
        updates["order"] = int(payload["order"])
    updates["updatedAt"] = now

    res = await faqs_col.update_one({"$or": [{"id": faq_id}, {"_id": faq_id}]}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="FAQ not found")
    updated = await faqs_col.find_one({"$or": [{"id": faq_id}, {"_id": faq_id}]})
    return {"success": True, "message": "FAQ updated successfully", "faq": clean_mongo_doc(updated)}


@app.delete("/api/admin/faqs/{faq_id}")
async def delete_faq(faq_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await faqs_col.delete_one({"$or": [{"id": faq_id}, {"_id": faq_id}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="FAQ not found")
    return {"success": True, "message": "FAQ deleted successfully"}


# ==============================================================================
# Reviews & Testimonials API (Public & Admin CRUD)
# ==============================================================================
DEFAULT_REVIEWS = [
    {
        "id": "rev-1",
        "author": "Acharya Vidhyadhar Joshi",
        "location": "Varanasi, UP",
        "rating": 5,
        "title": "Unmatched temple sanctity in daily Sandhya Aarti",
        "content": "For 35 years I have performed Ganga Aarti and temple puja. Modern agarbatti had become chemical perfume. VedaPavitra's Mysore Sandalwood is authentic Gandhashastra formulation. The aroma stays for 8 hours without stinging the eyes.",
        "productName": "Royal Mysore Sandalwood Bambooless Incense",
        "imageUrl": "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=80",
        "avatar": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80",
        "verifiedBuyer": True,
        "createdAt": "2026-09-15T10:00:00Z",
    },
    {
        "id": "rev-2",
        "author": "Dr. Sunita Deshmukh",
        "location": "Pune, Maharashtra",
        "rating": 5,
        "title": "Finally, zero headache or throat irritation!",
        "content": "Being asthmatic, I had completely stopped burning agarbatti at home. A friend gifted me VedaPavitra Cow Ghee Havan Cups. It smells purely of pure ghee, camphor, and natural herbs. My entire home feels sanctified and peaceful.",
        "productName": "Panchagavya Organic Cow Ghee Havan Cups",
        "imageUrl": "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=80",
        "avatar": "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80",
        "verifiedBuyer": True,
        "createdAt": "2026-09-20T14:30:00Z",
    },
    {
        "id": "rev-3",
        "author": "Rajesh & Meenakshi Iyer",
        "location": "Bengaluru, Karnataka",
        "rating": 5,
        "title": "Essential for morning meditation and Brahmamuhurta",
        "content": "The Kesar Chandan sticks burn so slowly and cleanly. The ash stays intact in the brass holder and doesn't scatter. Knowing that each purchase supports indigenous cow shelters makes it doubly blessed.",
        "productName": "Kashmiri Kesar Chandan Bambooless Incense",
        "imageUrl": "https://images.unsplash.com/photo-1609840114035-3c981b782dfe?auto=format&fit=crop&w=900&q=80",
        "avatar": "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80",
        "verifiedBuyer": True,
        "createdAt": "2026-09-28T08:15:00Z",
    },
]

@app.get("/api/admin/reviews")
async def get_admin_reviews(limit: int = 50, admin: Dict[str, Any] = Depends(require_admin_user)):
    cursor = reviews_col.find({}).sort("createdAt", -1).limit(limit)
    reviews = await cursor.to_list(length=limit)
    if not reviews:
        for r in DEFAULT_REVIEWS:
            await reviews_col.insert_one(r.copy())
        reviews = DEFAULT_REVIEWS
    return {"success": True, "reviews": clean_mongo_docs(reviews), "total": len(reviews)}


@app.post("/api/admin/reviews")
async def create_admin_review(payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    new_id = f"rev-{uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": new_id,
        "author": (payload.get("author") or "Devotee").strip(),
        "location": (payload.get("location") or "India").strip(),
        "rating": int(payload.get("rating", 5)),
        "title": (payload.get("title") or "").strip(),
        "content": (payload.get("content") or "").strip(),
        "productName": (payload.get("productName") or "VedaPavitra Incense").strip(),
        "imageUrl": (payload.get("imageUrl") or "").strip(),
        "avatar": (payload.get("avatar") or "").strip(),
        "verifiedBuyer": bool(payload.get("verifiedBuyer", True)),
        "createdAt": now,
        "updatedAt": now,
    }
    if not doc["content"]:
        raise HTTPException(status_code=400, detail="Review content is required")
    await reviews_col.insert_one(doc)
    created = await reviews_col.find_one({"id": new_id})
    return {"success": True, "message": "Testimonial created successfully", "review": clean_mongo_doc(created)}


@app.put("/api/admin/reviews/{rev_id}")
async def update_review(rev_id: str, payload: Dict[str, Any] = Body(...), admin: Dict[str, Any] = Depends(require_admin_user)):
    now = datetime.now(timezone.utc).isoformat()
    updates = {}
    if "author" in payload:
        updates["author"] = payload["author"].strip()
    if "location" in payload:
        updates["location"] = payload["location"].strip()
    if "rating" in payload:
        updates["rating"] = int(payload["rating"])
    if "title" in payload:
        updates["title"] = payload["title"].strip()
    if "content" in payload:
        updates["content"] = payload["content"].strip()
    if "productName" in payload:
        updates["productName"] = payload["productName"].strip()
    if "imageUrl" in payload:
        updates["imageUrl"] = (payload["imageUrl"] or "").strip()
    if "avatar" in payload:
        updates["avatar"] = (payload["avatar"] or "").strip()
    if "verifiedBuyer" in payload:
        updates["verifiedBuyer"] = bool(payload["verifiedBuyer"])
    updates["updatedAt"] = now

    res = await reviews_col.update_one({"$or": [{"id": rev_id}, {"_id": rev_id}]}, {"$set": updates})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Review not found")
    updated = await reviews_col.find_one({"$or": [{"id": rev_id}, {"_id": rev_id}]})
    return {"success": True, "message": "Testimonial updated successfully", "review": clean_mongo_doc(updated)}


@app.delete("/api/admin/reviews/{rev_id}")
async def delete_review(rev_id: str, admin: Dict[str, Any] = Depends(require_admin_user)):
    res = await reviews_col.delete_one({"$or": [{"id": rev_id}, {"_id": rev_id}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Review not found")
    return {"success": True, "message": "Testimonial deleted successfully"}


# ==============================================================================
# RAG-Based Devotional Chatbot Query API
# ==============================================================================
RAG_KNOWLEDGE_CORPUS = [
    {
        "topic": "Sandalwood Incense (Mysore Chandan)",
        "keywords": ["sandalwood", "chandan", "mysore", "agarbatti", "stick", "calm", "meditation"],
        "answer": "Our Royal Mysore Sandalwood Bambooless Incense is crafted from genuine Karnataka sandalwood paste, infused with natural Bhimseni camphor. It burns for 45-50 minutes with zero bamboo soot. Perfect for Brahmamuhurta meditation, Sandhya aarti, and calming anxiety.",
        "recommendedProduct": {
            "title": "Royal Mysore Sandalwood Bambooless Incense",
            "price": "₹499",
            "link": "/products/mysore-sandalwood-bambooless-incense",
            "tag": "Bestseller"
        }
    },
    {
        "topic": "Panchagavya Organic Cow Ghee Havan Cups",
        "keywords": ["havan", "ghee", "cow", "dung", "cup", "grah shuddhi", "yajna", "purification", "sambrani"],
        "answer": "Panchagavya Cow Ghee Havan Cups are designed for quick domestic Grah Shuddhi. Made with desi Gir cow dung, A2 bilona ghee, and 16 Vedic havan herbs. Simply light the outer rim for 15 seconds; it performs a mini Vedic yajna in 15-20 minutes, purifying home energy and neutralizing negative vastu.",
        "recommendedProduct": {
            "title": "Panchagavya Organic Cow Ghee Havan Cups (Pack of 12)",
            "price": "₹349",
            "link": "/collections/organic-havan-cups",
            "tag": "Daily Ritual"
        }
    },
    {
        "topic": "Kashmiri Kesar Chandan Incense",
        "keywords": ["kesar", "saffron", "morning", "puja", "temple", "wealth", "prosperity"],
        "answer": "Kashmiri Kesar Chandan blends certified saffron stigma extracts with sacred sandalwood. In Gandhashastra, Kesar-Chandan stimulates the Sahasrara and Ajna chakras and attracts positive auspicious Lakshmi vibrations during morning worship.",
        "recommendedProduct": {
            "title": "Kashmiri Kesar Chandan Bambooless Incense",
            "price": "₹399",
            "link": "/collections/bambooless-incense-sticks",
            "tag": "Devotional Aura"
        }
    },
    {
        "topic": "Guggal & Loban Sambrani Dhoop",
        "keywords": ["guggul", "guggal", "loban", "dhoop", "negative", "evil", "nazar", "protection"],
        "answer": "Our Organic Guggul & Loban resins are wild-harvested from sacred forest trees. When burned, they release dense, fragrant antiseptic smoke that eliminates airborne pathogens, clears evil eye (drishti/nazar), and protects the household boundary.",
        "recommendedProduct": {
            "title": "Pure Commiphora Mukul Organic Guggul Dhoop Cones",
            "price": "₹299",
            "link": "/collections/charcoal-free-dhoop-cones",
            "tag": "Vastu Protection"
        }
    },
    {
        "topic": "Bambooless & Charcoal-Free Purity Vidhi",
        "keywords": ["bambooless", "bamboo", "charcoal", "why", "smoke", "toxic", "ingredients", "safe"],
        "answer": "Gandhashastra texts and Shastras strictly forbid burning bamboo reed (Vamsha) in sacred puja because bamboo belongs to the grass family that releases heavy soot and disturbs ritual elemental balance. Commercial incense also uses black charcoal dust. VedaPavitra is 100% bambooless, 0% charcoal, and 100% natural flower/resin paste.",
        "recommendedProduct": {
            "title": "Explore Gandhashastra Certified Catalog",
            "price": "From ₹299",
            "link": "/collections",
            "tag": "100% Pure"
        }
    },
    {
        "topic": "Shipping, Delivery & Payment Methods",
        "keywords": ["shipping", "delivery", "cod", "payment", "days", "tracking", "free delivery", "order"],
        "answer": "We provide Free Delivery across India on all orders over ₹499 (nominal ₹49 for orders below ₹499). Dispatched within 24 hours via BlueDart / Delhivery Express with delivery in 2-4 business days. We support UPI (Google Pay, PhonePe, Paytm), Netbanking, Credit/Debit cards, and Cash on Delivery (COD).",
        "recommendedProduct": {
            "title": "The Sampoorna Daily Puja Hamper",
            "price": "₹999",
            "link": "/collections/curated-puja-combos",
            "tag": "Free Express Shipping"
        }
    },
    {
        "topic": "Account, Address Change & Login Policies",
        "keywords": ["login", "account", "address", "shipping address", "register", "password", "forgot"],
        "answer": "You can easily manage your account, view full order tracking, and update your saved shipping address anytime in your Devotee Portal at /account. To place an order, logging in is mandatory to ensure sacred order security. If you ever forget your password, simply use our 6-digit email verification code option.",
        "recommendedProduct": {
            "title": "Devotee Portal",
            "price": "Free Account",
            "link": "/account",
            "tag": "Portal"
        }
    },
]

@app.post("/api/chat/ask")
async def chat_rag_ask(payload: Dict[str, Any] = Body(...)):
    settings_doc = await settings_col.find_one({"id": "site_settings"})
    if settings_doc and settings_doc.get("chatbotEnabled") is False:
        raise HTTPException(status_code=403, detail="Sadhna AI Chatbot is currently disabled by administrator.")

    query = (payload.get("query") or "").strip()
    context = (payload.get("context") or "").strip()

    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty")

    query_lower = query.lower()
    best_match = None
    max_score = 0

    # Search through RAG Knowledge Corpus
    for item in RAG_KNOWLEDGE_CORPUS:
        score = 0
        for kw in item["keywords"]:
            if kw in query_lower:
                score += 2
        if item["topic"].lower() in query_lower:
            score += 5
        if context and item["topic"].lower() in context.lower():
            score += 3
        if score > max_score:
            max_score = score
            best_match = item

    if not best_match or max_score == 0:
        # Fallback intelligent answer
        response_text = (
            f"Namaste! In accordance with VedaPavitra's sacred Gandhashastra vidhi, our entire catalog is handcrafted "
            f"using 100% bambooless, charcoal-free botanical pastes, pure Gir cow ghee, and temple flowers. "
            f"Regarding '{query}', we recommend starting with our Royal Mysore Sandalwood or Panchagavya Havan Cups "
            f"for daily puja peace. Free shipping across India on orders above ₹499."
        )
        rec_product = {
            "title": "Royal Mysore Sandalwood Bambooless Incense",
            "price": "₹499",
            "link": "/products/mysore-sandalwood-bambooless-incense",
            "tag": "Most Cherished"
        }
    else:
        response_text = best_match["answer"]
        rec_product = best_match.get("recommendedProduct")

    return {
        "success": True,
        "query": query,
        "answer": response_text,
        "topic": best_match["topic"] if best_match else "Vedic Devotional Guidance",
        "recommendedProduct": rec_product,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


# ==============================================================================
# Product Customer Questions & Answers API (Storefront + Admin Console)
# ==============================================================================
async def _resolve_product_and_category(id_or_slug: str) -> tuple[Optional[Dict[str, Any]], str, str]:
    product = await products_col.find_one({"$or": [{"slug": id_or_slug}, {"id": id_or_slug}]})
    if not product:
        return None, "", "General Samagri"
    cat_id = (product.get("categoryIds") or [product.get("category") or ""])[0] or ""
    cat_name = cat_id or "Sacred Samagri"
    for c in DEFAULT_CATEGORIES:
        if c["id"] == cat_id or c["slug"] == cat_id:
            cat_name = c["name"]
            break
    else:
        col_doc = await collections_col.find_one({"$or": [{"id": cat_id}, {"slug": cat_id}]})
        if col_doc:
            cat_name = col_doc.get("title") or col_doc.get("name") or cat_name
    return clean_mongo_doc(product), cat_id, cat_name


@app.get("/api/products/{id_or_slug}/questions")
async def get_product_questions(id_or_slug: str):
    product, cat_id, cat_name = await _resolve_product_and_category(id_or_slug)
    or_clauses = [{"productId": id_or_slug}, {"productSlug": id_or_slug}]
    if product:
        or_clauses = [{"productId": product.get("id")}, {"productSlug": product.get("slug")}]
    items = await product_questions_col.find({"$or": or_clauses}).sort("createdAt", -1).to_list(length=100)
    return {
        "success": True,
        "questions": clean_mongo_docs(items),
        "productTitle": product.get("title") if product else id_or_slug,
        "categoryName": cat_name,
    }


@app.post("/api/products/{id_or_slug}/questions")
async def submit_product_question(id_or_slug: str, payload: Dict[str, Any] = Body(...)):
    question_text = (payload.get("question") or "").strip()
    if not question_text:
        raise HTTPException(status_code=400, detail="Question text is required")

    author_name = (payload.get("author") or payload.get("authorName") or "Devotee").strip()
    author_email = (payload.get("email") or "").strip()
    product, cat_id, cat_name = await _resolve_product_and_category(id_or_slug)
    now_iso = datetime.now(timezone.utc).isoformat()
    qid = f"pq-{uuid.uuid4().hex[:8]}"

    doc = {
        "id": qid,
        "productId": product.get("id") if product else (payload.get("productId") or id_or_slug),
        "productSlug": product.get("slug") if product else (payload.get("productSlug") or id_or_slug),
        "productTitle": product.get("title") if product else (payload.get("productTitle") or "Sacred Product"),
        "productImage": (product.get("images") or [{}])[0].get("url", "") if product else "",
        "categoryId": cat_id,
        "categoryName": cat_name,
        "author": author_name,
        "authorName": author_name,
        "authorEmail": author_email,
        "question": question_text,
        "answer": "",
        "answeredBy": "",
        "status": "PENDING",
        "createdAt": now_iso,
        "answeredAt": None,
    }
    await product_questions_col.insert_one(doc)
    created = await product_questions_col.find_one({"id": qid})
    return {"success": True, "question": clean_mongo_doc(created)}


@app.get("/api/admin/questions")
async def get_admin_product_questions(
    status_filter: Optional[str] = Query(None, alias="status"),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    query = {}
    if status_filter and status_filter.upper() in ("PENDING", "ANSWERED"):
        query["status"] = status_filter.upper()

    items = await product_questions_col.find(query).sort("createdAt", -1).to_list(length=200)
    prods = await products_col.find({}, {"id": 1, "slug": 1, "title": 1, "category": 1, "categoryIds": 1, "images": 1}).to_list(length=250)
    prod_map = {}
    for p in prods:
        if p.get("id"):
            prod_map[p["id"]] = p
        if p.get("slug"):
            prod_map[p["slug"]] = p

    cat_map = {c["id"]: c["name"] for c in DEFAULT_CATEGORIES}
    cat_map.update({c["slug"]: c["name"] for c in DEFAULT_CATEGORIES})
    cols = await collections_col.find({}).to_list(length=100)
    for col in cols:
        if col.get("id"):
            cat_map[col["id"]] = col.get("title") or col.get("name") or cat_map.get(col["id"], "")
        if col.get("slug"):
            cat_map[col["slug"]] = col.get("title") or col.get("name") or cat_map.get(col["slug"], "")

    enriched = []
    for item in items:
        clean_q = clean_mongo_doc(item)
        p_info = prod_map.get(clean_q.get("productId")) or prod_map.get(clean_q.get("productSlug"))
        if p_info:
            cid = (p_info.get("categoryIds") or [p_info.get("category") or ""])[0] or ""
            clean_q["productTitle"] = p_info.get("title") or clean_q.get("productTitle")
            clean_q["productSlug"] = p_info.get("slug") or clean_q.get("productSlug")
            clean_q["productImage"] = clean_q.get("productImage") or (p_info.get("images") or [{}])[0].get("url", "")
            clean_q["categoryId"] = cid
            clean_q["categoryName"] = cat_map.get(cid) or clean_q.get("categoryName") or cid or "General Samagri"
        enriched.append(clean_q)

    return {"success": True, "questions": enriched, "total": len(enriched)}


@app.patch("/api/admin/questions/{qid}/answer")
async def answer_admin_product_question(
    qid: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    answer_text = (payload.get("answer") or "").strip()
    if not answer_text:
        raise HTTPException(status_code=400, detail="Answer text cannot be empty")
    answered_by = (payload.get("answeredBy") or admin.get("name") or "VedaPavitra Seva Team").strip()
    now_iso = datetime.now(timezone.utc).isoformat()

    res = await product_questions_col.update_one(
        {"$or": [{"id": qid}, {"_id": qid}]},
        {
            "$set": {
                "answer": answer_text,
                "answeredBy": answered_by,
                "status": "ANSWERED",
                "answeredAt": now_iso,
                "updatedAt": now_iso,
            }
        },
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Question not found")
    updated = await product_questions_col.find_one({"$or": [{"id": qid}, {"_id": qid}]})
    return {"success": True, "question": clean_mongo_doc(updated)}


@app.delete("/api/admin/questions/{qid}")
async def delete_admin_product_question(
    qid: str,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    res = await product_questions_col.delete_one({"$or": [{"id": qid}, {"_id": qid}]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Question not found")
    return {"success": True, "message": "Question deleted"}


# ==============================================================================
# Permanent Bundle Offers API (3 for 1099 + 2 Free, 3 for 999) + Secure Cart Add
# ==============================================================================
@app.get("/api/permanent-offers")
async def get_public_permanent_offers():
    offers = await ensure_permanent_offers_seeded()
    active_offers = [o for o in offers if o.get("isEnabled") is not False]
    return {"success": True, "offers": active_offers}


@app.get("/api/admin/permanent-offers")
async def get_admin_permanent_offers(admin: Dict[str, Any] = Depends(require_admin_user)):
    offers = await ensure_permanent_offers_seeded()
    return {"success": True, "offers": offers}


@app.post("/api/admin/permanent-offers")
async def create_admin_permanent_offer(
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    await ensure_permanent_offers_seeded()
    bundle_price = max(1, round(float(payload.get("bundlePrice", 999))))
    required_count = max(1, min(10, int(payload.get("requiredCount", 3))))
    allow_free = bool(payload.get("allowFreeGifts", False))

    cleaned_free_items = []
    if allow_free:
        for idx, fg in enumerate((payload.get("freeItems") or [])[:4]):
            if not isinstance(fg, dict):
                continue
            gift_img = (fg.get("imageUrl") or fg.get("image") or "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80").strip()
            cleaned_free_items.append({
                "id": fg.get("id") or f"free-gift-{idx + 1}",
                "title": (fg.get("title") or f"Complimentary Gift #{idx + 1}").strip(),
                "subtitle": (fg.get("subtitle") or "Free").strip(),
                "imageUrl": gift_img,
                "image": gift_img,
                "productId": (fg.get("productId") or "").strip(),
                "variantId": (fg.get("variantId") or "").strip(),
            })

    heading_val = (payload.get("title") or payload.get("modalHeading") or f"Any {required_count} packs for ₹{bundle_price}").strip()
    subtitle_val = (payload.get("subtitle") or payload.get("modalSubheading") or (f"Pick any {required_count} packs + complimentary gifts" if allow_free else f"Pick any {required_count} packs flat ₹{bundle_price}")).strip()
    bar_label_val = (payload.get("barLabel") or payload.get("barText") or heading_val).strip()
    bar_sub_val = (payload.get("barSublabel") or payload.get("barSubtext") or subtitle_val).strip()
    now_iso = datetime.now(timezone.utc).isoformat()
    offer_id = f"poff-{uuid.uuid4().hex[:8]}"

    doc = {
        "id": offer_id,
        "title": heading_val,
        "subtitle": subtitle_val,
        "barLabel": bar_label_val,
        "barText": bar_label_val,
        "barSublabel": bar_sub_val,
        "barSubtext": bar_sub_val,
        "ctaText": (payload.get("ctaText") or f"Choose my {required_count}").strip(),
        "modalHeading": heading_val,
        "modalSubheading": subtitle_val,
        "requiredCount": required_count,
        "bundlePrice": bundle_price,
        "allowFreeGifts": allow_free,
        "isEnabled": bool(payload.get("isEnabled", True)),
        "freeItems": cleaned_free_items,
        "eligibleCategoryIds": [str(x) for x in (payload.get("eligibleCategoryIds") or [])],
        "eligibleProductIds": [str(x) for x in (payload.get("eligibleProductIds") or [])],
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    await permanent_offers_col.insert_one(doc)
    saved = await permanent_offers_col.find_one({"id": offer_id})
    return {"success": True, "offer": _normalize_permanent_offer(clean_mongo_doc(saved))}


@app.put("/api/admin/permanent-offers/{offer_id}")
async def update_admin_permanent_offer(
    offer_id: str,
    payload: Dict[str, Any] = Body(...),
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    await ensure_permanent_offers_seeded()
    existing = await permanent_offers_col.find_one({"id": offer_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Permanent offer not found")

    bundle_price = max(1, round(float(payload.get("bundlePrice", existing.get("bundlePrice", 999)))))
    required_count = max(1, min(10, int(payload.get("requiredCount", existing.get("requiredCount", 3)))))
    allow_free = bool(payload.get("allowFreeGifts", existing.get("allowFreeGifts", False)))

    cleaned_free_items = []
    if allow_free:
        raw_free = payload.get("freeItems") if "freeItems" in payload else existing.get("freeItems", [])
        for idx, fg in enumerate((raw_free or [])[:2]):
            if not isinstance(fg, dict):
                continue
            gift_img = (fg.get("imageUrl") or fg.get("image") or "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80").strip()
            cleaned_free_items.append({
                "id": fg.get("id") or f"free-gift-{idx + 1}",
                "title": (fg.get("title") or f"Complimentary Gift #{idx + 1}").strip(),
                "subtitle": (fg.get("subtitle") or "Free").strip(),
                "imageUrl": gift_img,
                "image": gift_img,
                "productId": (fg.get("productId") or "").strip(),
                "variantId": (fg.get("variantId") or "").strip(),
            })

    bar_label_val = (payload.get("barLabel") or payload.get("barText") or existing.get("barLabel") or existing.get("barText") or "").strip()
    bar_sub_val = (payload.get("barSublabel") or payload.get("barSubtext") or existing.get("barSublabel") or existing.get("barSubtext") or "").strip()
    subtitle_val = (payload.get("subtitle") or payload.get("modalSubheading") or existing.get("subtitle") or existing.get("modalSubheading") or "").strip()
    heading_val = (payload.get("title") or payload.get("modalHeading") or existing.get("title") or existing.get("modalHeading") or "").strip()

    updates = {
        "title": heading_val,
        "subtitle": subtitle_val,
        "barLabel": bar_label_val,
        "barText": bar_label_val,
        "barSublabel": bar_sub_val,
        "barSubtext": bar_sub_val,
        "ctaText": (payload.get("ctaText") or existing.get("ctaText") or "Choose my 3").strip(),
        "modalHeading": heading_val or "Pick any 3 products",
        "modalSubheading": subtitle_val,
        "requiredCount": required_count,
        "bundlePrice": bundle_price,
        "allowFreeGifts": allow_free,
        "isEnabled": bool(payload.get("isEnabled", existing.get("isEnabled", True))),
        "freeItems": cleaned_free_items,
        "eligibleCategoryIds": [str(x) for x in (payload.get("eligibleCategoryIds") or existing.get("eligibleCategoryIds") or [])],
        "eligibleProductIds": [str(x) for x in (payload.get("eligibleProductIds") or existing.get("eligibleProductIds") or [])],
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    await permanent_offers_col.update_one({"id": offer_id}, {"$set": updates})
    saved = await permanent_offers_col.find_one({"id": offer_id})
    return {"success": True, "offer": _normalize_permanent_offer(clean_mongo_doc(saved))}


@app.patch("/api/admin/permanent-offers/{offer_id}/toggle")
async def toggle_admin_permanent_offer(
    offer_id: str,
    admin: Dict[str, Any] = Depends(require_admin_user),
):
    await ensure_permanent_offers_seeded()
    existing = await permanent_offers_col.find_one({"id": offer_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Permanent offer not found")
    next_state = not bool(existing.get("isEnabled", True))
    await permanent_offers_col.update_one(
        {"id": offer_id},
        {"$set": {"isEnabled": next_state, "updatedAt": datetime.now(timezone.utc).isoformat()}},
    )
    updated = await permanent_offers_col.find_one({"id": offer_id})
    return {"success": True, "offer": clean_mongo_doc(updated)}


@app.post("/api/cart/permanent-offer")
async def add_permanent_offer_to_cart(payload: Dict[str, Any] = Body(...)):
    """Server-authoritative fixed-price bundle builder checkout entry (prevents client price tampering)."""
    await ensure_permanent_offers_seeded()
    guest_token = payload.get("guestToken") or "gt_guest"
    offer_id = (payload.get("offerId") or "").strip()
    selected_items = payload.get("items") or []

    offer = await permanent_offers_col.find_one({"id": offer_id})
    if not offer:
        raise HTTPException(status_code=404, detail="Offer not found")
    if not offer.get("isEnabled", True):
        raise HTTPException(status_code=400, detail="This promotional bundle offer is currently disabled")

    required_count = int(offer.get("requiredCount", 3))
    if len(selected_items) != required_count:
        raise HTTPException(status_code=400, detail=f"Please select exactly {required_count} items for this offer")

    # Resolve & verify every selected product from MongoDB
    resolved = []
    eligible_pids = set(offer.get("eligibleProductIds") or [])
    eligible_cids = set(offer.get("eligibleCategoryIds") or [])

    for entry in selected_items:
        pid = entry.get("productId") or entry.get("id")
        vid = entry.get("variantId")
        prod_doc = await products_col.find_one({"$or": [{"id": pid}, {"slug": pid}]})
        if not prod_doc:
            raise HTTPException(status_code=404, detail=f"Selected product '{pid}' was not found")

        if eligible_pids and prod_doc.get("id") not in eligible_pids:
            raise HTTPException(status_code=400, detail=f"'{prod_doc.get('title')}' is not eligible for this offer")
        if eligible_cids:
            prod_cats = set(prod_doc.get("categoryIds") or [])
            if prod_doc.get("category"):
                prod_cats.add(prod_doc["category"])
            if not prod_cats.intersection(eligible_cids):
                raise HTTPException(status_code=400, detail=f"'{prod_doc.get('title')}' is not in the eligible categories")

        variants = prod_doc.get("variants") or []
        chosen_var = next((v for v in variants if v.get("id") == vid), None) or (variants[0] if variants else {})
        resolved.append((prod_doc, chosen_var))

    # Server-enforced atomic pure combo item (paid packs + included free gifts cannot be separated)
    bundle_price = int(round(float(offer.get("bundlePrice", 1099))))
    bundle_group_id = f"poff-{offer_id}-{uuid.uuid4().hex[:6]}"
    offer_label = offer.get("title") or f"Pick Any {required_count} @ ₹{bundle_price}"

    cart = await get_or_create_cart(guest_token)
    cart_items = cart.get("items", [])

    combo_sub_items = []
    original_total = 0.0
    primary_combo_img = "https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=600&q=80"
    for idx, (prod_doc, chosen_var) in enumerate(resolved):
        img_url = ((prod_doc.get("images") or [{}])[0].get("url")) or primary_combo_img
        if idx == 0:
            primary_combo_img = img_url
        original_total += float(chosen_var.get("price") or (bundle_price / max(1, required_count)))
        combo_sub_items.append({
            "productId": prod_doc.get("id"),
            "slug": prod_doc.get("slug"),
            "variantId": chosen_var.get("id") or "default",
            "title": prod_doc.get("title"),
            "variantTitle": chosen_var.get("title") or "Standard Pack",
            "image": img_url,
        })

    free_gifts_list = []
    if offer.get("allowFreeGifts") and offer.get("freeItems"):
        for idx, fg in enumerate(offer["freeItems"]):
            gift_img = fg.get("imageUrl") or fg.get("image") or "https://images.unsplash.com/photo-1615397349754-cfa2066a298e?auto=format&fit=crop&w=400&q=80"
            free_gifts_list.append({
                "id": fg.get("id") or f"free-gift-{idx + 1}",
                "productId": fg.get("productId") or fg.get("id") or "free-gift",
                "variantId": fg.get("variantId") or "gift",
                "title": fg.get("title") or "Complimentary Sacred Gift",
                "subtitle": fg.get("subtitle") or "Free",
                "imageUrl": gift_img,
            })

    variant_summary = f"{required_count} Chosen Packs" + (f" + {len(free_gifts_list)} Free Gifts" if free_gifts_list else "")
    cart_items.append({
        "id": f"combo-{bundle_group_id}",
        "productId": f"offer-{offer_id}",
        "variantId": bundle_group_id,
        "title": offer_label,
        "variantTitle": variant_summary,
        "price": bundle_price,
        "originalPrice": original_total,
        "image": primary_combo_img,
        "quantity": 1,
        "total": bundle_price,
        "isBundleItem": True,
        "isPureCombo": True,
        "requiredCount": required_count,
        "bundleId": bundle_group_id,
        "offerId": offer_id,
        "bundleName": offer_label,
        "comboItems": combo_sub_items,
        "freeGifts": free_gifts_list,
        "product": {
            "id": f"offer-{offer_id}",
            "slug": resolved[0][0].get("slug") if resolved else "",
            "title": offer_label,
            "images": [{"url": primary_combo_img}],
        },
        "variant": {
            "id": bundle_group_id,
            "title": variant_summary,
            "price": bundle_price,
            "image": primary_combo_img,
        },
    })

    await carts_col.update_one(
        {"guestToken": guest_token},
        {"$set": {"items": cart_items, "updatedAt": datetime.now(timezone.utc).isoformat()}},
    )
    return {
        "success": True,
        "message": f"Added {offer_label} to your sacred cart!",
        "data": await build_cart_response_data(guest_token),
    }


# ==============================================================================
# Next-Gen Smart Commerce APIs: Subscriptions, Ritual Finder Quiz & Stock Alerts
# ==============================================================================
@app.get("/api/subscriptions")
async def get_customer_subscriptions(request: Request):
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required to view your subscriptions")
    payload = get_authenticated_user_from_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    subs = await subscriptions_col.find({
        "$or": [
            {"userId": payload.get("id")},
            {"customerEmail": (payload.get("email") or "").lower()},
        ]
    }).sort("createdAt", -1).to_list(length=50)
    return {"success": True, "subscriptions": clean_mongo_docs(subs)}


@app.patch("/api/subscriptions/{sub_id}")
async def update_customer_subscription(sub_id: str, request: Request, payload_body: Dict[str, Any] = Body(...)):
    token = request.cookies.get("vedapavitra_session")
    if not token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Sign in required")
    user_payload = get_authenticated_user_from_token(token)
    if not user_payload:
        raise HTTPException(status_code=401, detail="Invalid session")

    sub = await subscriptions_col.find_one({"id": sub_id})
    if not sub:
        raise HTTPException(status_code=404, detail="Subscription not found")

    is_admin = user_payload.get("role") in ("ADMIN", "SUPER_ADMIN")
    is_owner = (
        (sub.get("userId") and sub.get("userId") == user_payload.get("id"))
        or (sub.get("customerEmail") and sub.get("customerEmail") == (user_payload.get("email") or "").lower())
    )
    if not is_admin and not is_owner:
        raise HTTPException(status_code=403, detail="Access denied")

    updates: Dict[str, Any] = {"updatedAt": datetime.now(timezone.utc).isoformat()}
    if payload_body.get("status") in ("ACTIVE", "PAUSED", "CANCELLED"):
        updates["status"] = payload_body["status"]
    if payload_body.get("cadenceDays") is not None:
        days_val = int(payload_body["cadenceDays"])
        if days_val in (15, 30, 60):
            updates["cadenceDays"] = days_val
            updates["nextRefillDate"] = (datetime.now(timezone.utc) + timedelta(days=days_val)).isoformat()

    await subscriptions_col.update_one({"id": sub_id}, {"$set": updates})
    updated = await subscriptions_col.find_one({"id": sub_id})
    return {"success": True, "subscription": clean_mongo_doc(updated)}


@app.get("/api/admin/subscriptions")
async def get_admin_subscriptions(admin: Dict[str, Any] = Depends(require_admin_user)):
    subs = await subscriptions_col.find({}).sort("createdAt", -1).to_list(length=100)
    return {"success": True, "subscriptions": clean_mongo_docs(subs)}


@app.post("/api/products/{id_or_slug}/stock-alert")
async def subscribe_back_in_stock(id_or_slug: str, payload: Dict[str, Any] = Body(...)):
    product = await products_col.find_one({"$or": [{"slug": id_or_slug}, {"id": id_or_slug}]})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    raw_email = (payload.get("email") or "").strip()
    raw_phone = (payload.get("phone") or "").strip()
    if not raw_email and not raw_phone:
        raise HTTPException(status_code=400, detail="Please enter your email or WhatsApp phone number")
    email = _validate_perfect_email(raw_email, required=False)
    phone, _ = _validate_indian_phone(raw_phone, required=False)
    channel = (payload.get("channel") or ("WHATSAPP" if phone and not email else "EMAIL")).upper()
    variant_id = (payload.get("variantId") or ((product.get("variants") or [{}])[0].get("id")) or "").strip()

    existing = await stock_alerts_col.find_one({
        "productId": product.get("id"),
        "variantId": variant_id,
        "status": "WAITING",
        "$or": [c for c in [{"email": email} if email else None, {"phone": phone} if phone else None] if c],
    })
    if existing:
        return {"success": True, "alreadySubscribed": True, "message": "You are already on the priority restock alert list!", "alert": clean_mongo_doc(existing)}

    variant_title = next(
        (v.get("title") for v in (product.get("variants") or []) if v.get("id") == variant_id),
        "Standard Pack",
    )
    now_iso = datetime.now(timezone.utc).isoformat()
    alert_doc = {
        "id": f"stk-{uuid.uuid4().hex[:8]}",
        "productId": product.get("id"),
        "productSlug": product.get("slug"),
        "productTitle": product.get("title"),
        "variantId": variant_id,
        "variantTitle": variant_title,
        "email": email,
        "phone": phone,
        "channel": channel,
        "status": "WAITING",
        "createdAt": now_iso,
    }
    await stock_alerts_col.insert_one(alert_doc)
    saved = await stock_alerts_col.find_one({"id": alert_doc["id"]})
    return {
        "success": True,
        "message": f"Restock alert activated! We will notify you as soon as {product.get('title')} ({variant_title}) returns.",
        "alert": clean_mongo_doc(saved),
    }


@app.get("/api/admin/stock-alerts")
async def get_admin_stock_alerts(admin: Dict[str, Any] = Depends(require_admin_user)):
    alerts = await stock_alerts_col.find({}).sort("createdAt", -1).to_list(length=150)
    return {"success": True, "alerts": clean_mongo_docs(alerts)}


@app.post("/api/recommendations/ritual-finder")
async def recommend_ritual_bundle(payload: Dict[str, Any] = Body(...)):
    """Interactive 3-step Aroma & Puja Finder scoring engine returning Top 3 personalized packs."""
    settings_doc = await settings_col.find_one({"id": "site_settings"})
    if settings_doc and settings_doc.get("ritualQuizEnabled") is False:
        raise HTTPException(status_code=403, detail="Ritual Finder Quiz is currently disabled by administrator.")

    purpose = (payload.get("purpose") or "daily_aarti").lower()
    smoke = (payload.get("smokeSensitivity") or "ultra_mild").lower()
    aroma = (payload.get("aromaPreference") or "sandalwood").lower()

    KEYWORD_MAP = {
        "daily_aarti": ["incense", "agarbatti", "aarti", "daily", "temple", "puja", "stick"],
        "meditation": ["sandalwood", "chandan", "meditation", "calm", "yoga", "dhyana", "kesar"],
        "havan": ["havan", "ghee", "cow", "samagri", "dhoop", "cup", "loban", "guggal"],
        "gifting": ["combo", "gift", "attar", "brass", "hamper", "diya", "box"],
        "ultra_mild": ["bambooless", "attar", "mild", "asthma", "low smoke", "floral", "gulab", "mogra"],
        "balanced": ["chandan", "sandalwood", "tulsi", "camphor", "dhoop", "stick"],
        "rich": ["havan", "loban", "guggal", "oudh", "dhoop", "cup"],
        "sandalwood": ["sandalwood", "chandan", "mysore", "kesar", "wood"],
        "floral": ["gulab", "rose", "mogra", "jasmine", "attar", "lotus", "flower"],
        "resin": ["loban", "guggal", "havan", "dhoop", "oudh", "camphor", "sambrani"],
        "herbal": ["tulsi", "neem", "cow", "panchagavya", "herbs", "vedic", "camphor"],
    }

    target_words = (
        KEYWORD_MAP.get(purpose, [])
        + KEYWORD_MAP.get(smoke, [])
        + KEYWORD_MAP.get(aroma, [])
    )

    all_products = await products_col.find({}).to_list(length=120)
    scored = []
    for p in all_products:
        variants = p.get("variants") or []
        in_stock_vars = [v for v in variants if int(v.get("stockQuantity") or 0) > 0]
        if not in_stock_vars and variants:
            continue
        blob = " ".join([
            str(p.get("title", "")),
            str(p.get("subtitle", "")),
            str(p.get("description", "")),
            str(p.get("shortDesc", "")),
            str(p.get("fragrance", "")),
            str(p.get("category", "")),
            " ".join(p.get("tags") or []),
        ]).lower()
        score = sum(3 if w in blob else 0 for w in target_words)
        if p.get("isBestseller"):
            score += 1
        scored.append((score, clean_mongo_doc(p)))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    top_products = [pair[1] for pair in scored[:3]]
    if len(top_products) < 3:
        seen_ids = {x.get("id") for x in top_products}
        for _, p_doc in scored:
            if p_doc.get("id") not in seen_ids:
                top_products.append(p_doc)
                seen_ids.add(p_doc.get("id"))
            if len(top_products) >= 3:
                break

    offers = await ensure_permanent_offers_seeded()
    active_offers = [o for o in offers if o.get("isEnabled") is not False]

    return {
        "success": True,
        "headline": "Your Sacred 3-Pack Ritual Match",
        "rationale": f"Curated for {purpose.replace('_', ' ')} with {smoke.replace('_', ' ')} smoke & {aroma} notes.",
        "products": top_products,
        "availableOffers": active_offers,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)

