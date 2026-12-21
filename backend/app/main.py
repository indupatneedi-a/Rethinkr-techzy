import hashlib
import json
import secrets
import shutil
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .ai_service import (
    GeminiAnalysisError,
    GeminiNotConfiguredError,
    analyze_plastic_image,
    calculate_value_estimate,
    get_active_model_key,
    get_circular_recommendations,
)
from .config import (
    CORS_ORIGINS,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    PLASTIC_MARKET_RATES,
    QUALITY_MULTIPLIERS,
    QR_CODES_DIR,
    SUPABASE_URL,
    UPLOADS_DIR,
    WATSONX_API_KEY,
)
from .database import (
    get_cached_scan,
    get_conn,
    init_db,
    list_smart_buyer_matches,
    row_to_dict,
    save_cached_scan,
    utc_now_iso,
)
from .qr_service import generate_batch_qr_data_url, generate_batch_qr_file, get_passport_url


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="RETHINKR API",
    description="AI-powered plastic waste management, marketplace, and QR Plastic Impact Passport backend.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS + ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


# ---------- Pydantic Schemas ----------

class UserCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=160)
    phone: str = ""
    role: str = Field(..., pattern="^(household|shop|collector|recycler|buyer|shg|municipality)$")
    location: str = Field(..., min_length=2, max_length=160)
    organization: str = ""
    accepted_materials: str = ""


class EstimateRequest(BaseModel):
    plastic_type: str
    quality_grade: str = "Clean"
    weight_kg: Optional[float] = Field(default=None, gt=0)


class ListingCreate(BaseModel):
    seller_id: int
    title: str = Field(..., min_length=3, max_length=160)
    plastic_type: str
    quality_grade: str
    weight_kg: float = Field(..., gt=0, le=50000)
    location: str = Field(..., min_length=2, max_length=160)
    notes: str = ""
    pickup_mode: str = "Collector Pickup"
    ai_confidence: float = 0.0
    ai_source: str = "manual-entry"
    ai_summary: str = ""
    image_path: str = ""


class OfferCreate(BaseModel):
    buyer_id: int
    rate_per_kg: float = Field(..., gt=0)
    pickup_preference: str = "Collector Pickup"
    message: str = ""


class StatusUpdateRequest(BaseModel):
    status: str = Field(
        ...,
        pattern="^(Collector Assigned|Picked Up|Delivered to Recycler|Recycled & Verified)$",
    )
    actor_id: int
    location: str = ""
    notes: str = ""
    assigned_collector_id: Optional[int] = None
    final_payout: Optional[float] = None


# ---------- Helper ----------

def _hydrate_listing(conn, row) -> Dict[str, Any]:
    item = row_to_dict(row)
    seller = conn.execute(
        "SELECT id, name, role, location, organization, phone FROM users WHERE id = ?",
        (item["seller_id"],),
    ).fetchone()
    item["seller"] = row_to_dict(seller) if seller else None

    if item.get("assigned_collector_id"):
        col = conn.execute(
            "SELECT id, name, role, location, organization, phone FROM users WHERE id = ?",
            (item["assigned_collector_id"],),
        ).fetchone()
        item["assigned_collector"] = row_to_dict(col) if col else None
    else:
        item["assigned_collector"] = None

    offers = conn.execute(
        """
        SELECT o.*, u.name AS buyer_name, u.role AS buyer_role, u.organization AS buyer_org, u.location AS buyer_location
        FROM offers o
        JOIN users u ON u.id = o.buyer_id
        WHERE o.listing_id = ?
        ORDER BY o.rate_per_kg DESC, o.created_at DESC
        """,
        (item["id"],),
    ).fetchall()
    item["offers"] = [row_to_dict(o) for o in offers]
    item["offer_count"] = len(item["offers"])

    try:
        item["circular_recommendations"] = json.loads(item.get("circular_recommendations_json") or "{}")
    except json.JSONDecodeError:
        item["circular_recommendations"] = get_circular_recommendations(item["plastic_type"], item["quality_grade"])

    rate_info = PLASTIC_MARKET_RATES.get(item["plastic_type"], PLASTIC_MARKET_RATES["OTHER"])
    item["co2_potential_kg"] = round(rate_info["co2_per_kg"] * float(item["weight_kg"]), 2)
    item["passport_url"] = get_passport_url(item["batch_code"])
    item["qr_image_url"] = f"/api/qr/{item['batch_code']}.png"
    item["smart_matches"] = list_smart_buyer_matches(conn, item["plastic_type"], float(item["weight_kg"]))
    return item


def _generate_batch_code(conn) -> str:
    while True:
        code = f"RTK-2026-{secrets.randbelow(9000) + 1000}"
        exists = conn.execute("SELECT 1 FROM listings WHERE batch_code = ?", (code,)).fetchone()
        if not exists:
            return code


# ---------- Routes ----------

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "app": "RETHINKR API",
        "integrations": {
            "gemini_api": f"configured ({GEMINI_MODEL})" if GEMINI_API_KEY else "not configured (GEMINI_API_KEY required)",
            "watsonx_ai": "configured" if WATSONX_API_KEY else "planned (local circular engine active)",
            "database": "supabase-configured" if SUPABASE_URL else "sqlite-local (supabase_schema.sql ready)",
        },
        "plastic_rates": PLASTIC_MARKET_RATES,
        "quality_multipliers": QUALITY_MULTIPLIERS,
    }


@app.get("/api/users")
def get_users(role: Optional[str] = Query(default=None)):
    with get_conn() as conn:
        if role:
            rows = conn.execute("SELECT * FROM users WHERE role = ? ORDER BY id ASC", (role,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM users ORDER BY id ASC").fetchall()
        return [row_to_dict(r) for r in rows]


@app.post("/api/users")
def create_user(payload: UserCreate):
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT * FROM users WHERE lower(email) = lower(?)",
            (payload.email.strip(),),
        ).fetchone()
        if existing:
            return {"user": row_to_dict(existing), "existing": True}

        cur = conn.execute(
            """
            INSERT INTO users (name, email, phone, role, location, organization, accepted_materials, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                payload.email.strip().lower(),
                payload.phone.strip(),
                payload.role,
                payload.location.strip(),
                payload.organization.strip(),
                payload.accepted_materials.strip().upper(),
                utc_now_iso(),
            ),
        )
        created = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"user": row_to_dict(created), "existing": False}


@app.post("/api/estimate")
def estimate_value(payload: EstimateRequest):
    est = calculate_value_estimate(payload.plastic_type, payload.quality_grade, payload.weight_kg)
    recs = get_circular_recommendations(est["plastic_type"], est["quality_grade"])
    with get_conn() as conn:
        matches = list_smart_buyer_matches(conn, est["plastic_type"], est["weight_kg"])
    return {
        "value_estimate": est,
        "circular_recommendations": recs,
        "smart_matches": matches,
    }


@app.post("/api/ai/scan")
async def scan_plastic(
    image: UploadFile = File(...),
    weight_kg: Optional[float] = Form(default=None),
    file_hash: str = Form(""),
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload a valid image file (JPEG, PNG, or WebP).")

    raw_bytes = await image.read()
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")
    if len(raw_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large. Max size is 10 MB.")

    # Compute deterministic content hash (preferring original pre-compression hash if provided)
    computed_hash = hashlib.sha256(raw_bytes).hexdigest()
    clean_client_hash = file_hash.strip().lower()
    image_hash = clean_client_hash if (len(clean_client_hash) >= 16 and len(clean_client_hash) <= 128) else computed_hash
    model_key = get_active_model_key()
    cache_key = f"{image_hash}:{model_key}"
    safe_weight = float(weight_kg) if (weight_kg is not None and float(weight_kg) > 0) else None

    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail=(
                "Automatic plastic identification requires GEMINI_API_KEY to be configured on the backend server. "
                "Add GEMINI_API_KEY to backend/.env (or your host environment variables) and restart the backend."
            ),
        )

    with get_conn() as conn:
        cached = get_cached_scan(conn, cache_key)
        if cached is not None:
            matches = (
                []
                if not cached.get("is_rate_supported")
                else list_smart_buyer_matches(conn, cached["plastic_type"], safe_weight)
            )
            return {
                **cached,
                "image_hash": image_hash,
                "cached": True,
                "smart_matches": matches,
            }

    # Save uploaded image so the resulting listing can display it
    ext = Path(image.filename or "scan.jpg").suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        ext = ".jpg"
    saved_name = f"scan_{image_hash[:12]}{ext}"
    saved_path = UPLOADS_DIR / saved_name
    if not saved_path.exists():
        saved_path.write_bytes(raw_bytes)

    try:
        analysis = await analyze_plastic_image(
            image_bytes=raw_bytes,
            content_type=image.content_type,
            weight_kg=safe_weight,
        )
    except GeminiNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiAnalysisError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not analyze image: {exc}") from exc

    response_payload = {
        **analysis,
        "image_path": f"/uploads/{saved_name}",
        "image_hash": image_hash,
        "cached": False,
    }

    with get_conn() as conn:
        save_cached_scan(
            conn=conn,
            cache_key=cache_key,
            image_hash=image_hash,
            model_key=model_key,
            hint_normalized="",
            result=response_payload,
        )
        matches = (
            []
            if not analysis.get("is_rate_supported")
            else list_smart_buyer_matches(conn, analysis["plastic_type"], safe_weight)
        )

    return {
        **response_payload,
        "smart_matches": matches,
    }


@app.get("/api/listings")
def get_listings(
    plastic_type: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
):
    clauses: List[str] = []
    params: List[Any] = []

    if plastic_type and plastic_type.upper() != "ALL":
        clauses.append("plastic_type = ?")
        params.append(plastic_type.upper())
    if status and status != "ALL":
        clauses.append("status = ?")
        params.append(status)
    if search:
        q = f"%{search.strip().lower()}%"
        clauses.append("(lower(title) LIKE ? OR lower(location) LIKE ? OR lower(batch_code) LIKE ?)")
        params.extend([q, q, q])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM listings {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
        return [_hydrate_listing(conn, r) for r in rows]


@app.get("/api/listings/{listing_id}")
def get_listing(listing_id: int):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found.")
        return _hydrate_listing(conn, row)


@app.post("/api/listings")
def create_listing(payload: ListingCreate):
    with get_conn() as conn:
        seller = conn.execute("SELECT * FROM users WHERE id = ?", (payload.seller_id,)).fetchone()
        if not seller:
            raise HTTPException(status_code=404, detail="Seller account not found.")

        p_type = payload.plastic_type.upper()
        if p_type not in PLASTIC_MARKET_RATES:
            p_type = "OTHER"
        q_grade = payload.quality_grade if payload.quality_grade in QUALITY_MULTIPLIERS else "Slightly Soiled"

        est = calculate_value_estimate(p_type, q_grade, payload.weight_kg)
        recs = get_circular_recommendations(p_type, q_grade)
        batch_code = _generate_batch_code(conn)
        now = utc_now_iso()

        cur = conn.execute(
            """
            INSERT INTO listings (
                batch_code, seller_id, title, plastic_type, quality_grade, weight_kg,
                estimated_min_value, estimated_max_value, estimated_rate_per_kg,
                ai_confidence, ai_source, ai_summary, circular_recommendations_json,
                location, image_path, notes, status, pickup_mode, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Listed', ?, ?, ?)
            """,
            (
                batch_code,
                payload.seller_id,
                payload.title.strip(),
                p_type,
                q_grade,
                round(float(payload.weight_kg), 2),
                est["estimated_min_value"],
                est["estimated_max_value"],
                est["estimated_rate_per_kg"],
                round(float(payload.ai_confidence), 1),
                payload.ai_source,
                payload.ai_summary.strip(),
                json.dumps(recs),
                payload.location.strip(),
                payload.image_path.strip(),
                payload.notes.strip(),
                payload.pickup_mode,
                now,
                now,
            ),
        )
        listing_id = cur.lastrowid

        conn.execute(
            """
            INSERT INTO tracking_events (listing_id, batch_code, stage, actor_name, actor_role, location, notes, created_at)
            VALUES (?, ?, 'Batch Listed & Scanned', ?, ?, ?, ?, ?)
            """,
            (
                listing_id,
                batch_code,
                seller["name"],
                seller["role"],
                payload.location.strip(),
                f"Listed {payload.weight_kg:.1f} kg of {q_grade.lower()} {p_type}. Unique QR Impact Passport created.",
                now,
            ),
        )

        generate_batch_qr_file(batch_code)
        created = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        return _hydrate_listing(conn, created)


@app.post("/api/listings/{listing_id}/offers")
def submit_offer(listing_id: int, payload: OfferCreate):
    with get_conn() as conn:
        listing = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        if not listing:
            raise HTTPException(status_code=404, detail="Listing not found.")
        if listing["status"] != "Listed":
            raise HTTPException(status_code=400, detail="This batch already has an accepted offer.")

        buyer = conn.execute("SELECT * FROM users WHERE id = ?", (payload.buyer_id,)).fetchone()
        if not buyer:
            raise HTTPException(status_code=404, detail="Buyer account not found.")

        total_amount = round(float(payload.rate_per_kg) * float(listing["weight_kg"]), 2)
        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)
            """,
            (
                listing_id,
                payload.buyer_id,
                round(float(payload.rate_per_kg), 2),
                total_amount,
                payload.pickup_preference,
                payload.message.strip(),
                now,
            ),
        )
        updated = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        return _hydrate_listing(conn, updated)


@app.post("/api/listings/{listing_id}/offers/{offer_id}/accept")
def accept_offer(listing_id: int, offer_id: int):
    with get_conn() as conn:
        listing = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        if not listing:
            raise HTTPException(status_code=404, detail="Listing not found.")

        offer = conn.execute(
            "SELECT * FROM offers WHERE id = ? AND listing_id = ?",
            (offer_id, listing_id),
        ).fetchone()
        if not offer:
            raise HTTPException(status_code=404, detail="Offer not found.")

        seller = conn.execute("SELECT * FROM users WHERE id = ?", (listing["seller_id"],)).fetchone()
        buyer = conn.execute("SELECT * FROM users WHERE id = ?", (offer["buyer_id"],)).fetchone()
        now = utc_now_iso()

        conn.execute("UPDATE offers SET status = 'Rejected' WHERE listing_id = ? AND id != ?", (listing_id, offer_id))
        conn.execute("UPDATE offers SET status = 'Accepted' WHERE id = ?", (offer_id,))
        conn.execute(
            """
            UPDATE listings
            SET status = 'Offer Accepted', accepted_offer_id = ?, pickup_mode = ?, final_payout = ?, updated_at = ?
            WHERE id = ?
            """,
            (offer_id, offer["pickup_preference"], offer["total_amount"], now, listing_id),
        )

        conn.execute(
            """
            INSERT INTO tracking_events (listing_id, batch_code, stage, actor_name, actor_role, location, notes, created_at)
            VALUES (?, ?, 'Offer Accepted', ?, ?, ?, ?, ?)
            """,
            (
                listing_id,
                listing["batch_code"],
                seller["name"] if seller else "Seller",
                seller["role"] if seller else "household",
                listing["location"],
                f"Accepted ₹{offer['rate_per_kg']:.2f}/kg (₹{offer['total_amount']:.2f} est. payout) from {buyer['name'] if buyer else 'Buyer'}.",
                now,
            ),
        )
        updated = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        return _hydrate_listing(conn, updated)


@app.post("/api/listings/{listing_id}/status")
def update_logistics_status(listing_id: int, payload: StatusUpdateRequest):
    with get_conn() as conn:
        listing = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        if not listing:
            raise HTTPException(status_code=404, detail="Listing not found.")

        actor = conn.execute("SELECT * FROM users WHERE id = ?", (payload.actor_id,)).fetchone()
        if not actor:
            raise HTTPException(status_code=404, detail="Actor user not found.")

        now = utc_now_iso()
        collector_id = payload.assigned_collector_id or listing["assigned_collector_id"]
        confirmed_at = listing["recycler_confirmed_at"]
        final_payout = listing["final_payout"]

        if payload.status == "Recycled & Verified":
            if actor["role"] not in {"recycler", "municipality"}:
                raise HTTPException(
                    status_code=403,
                    detail="Only a verified Recycler or Municipality role can confirm recycling completion.",
                )
            confirmed_at = now
            if payload.final_payout is not None and payload.final_payout > 0:
                final_payout = round(float(payload.final_payout), 2)
            elif final_payout is None:
                final_payout = round(float(listing["estimated_rate_per_kg"]) * float(listing["weight_kg"]), 2)

        conn.execute(
            """
            UPDATE listings
            SET status = ?, assigned_collector_id = ?, pickup_notes = ?,
                final_payout = ?, recycler_confirmed_at = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.status,
                collector_id,
                payload.notes.strip() or listing["pickup_notes"],
                final_payout,
                confirmed_at,
                now,
                listing_id,
            ),
        )

        event_note = payload.notes.strip() or f"Batch moved to '{payload.status}'."
        if payload.status == "Recycled & Verified" and final_payout is not None:
            event_note += f" Confirmed payout: ₹{final_payout:.2f}. Counted toward Impact Dashboard."

        conn.execute(
            """
            INSERT INTO tracking_events (listing_id, batch_code, stage, actor_name, actor_role, location, notes, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                listing_id,
                listing["batch_code"],
                payload.status,
                actor["name"],
                actor["role"],
                payload.location.strip() or listing["location"],
                event_note,
                now,
            ),
        )

        updated = conn.execute("SELECT * FROM listings WHERE id = ?", (listing_id,)).fetchone()
        return _hydrate_listing(conn, updated)


@app.get("/api/passport/{batch_code}")
def get_passport(batch_code: str):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM listings WHERE upper(batch_code) = upper(?)",
            (batch_code.strip(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Plastic Impact Passport not found.")

        listing = _hydrate_listing(conn, row)
        events = conn.execute(
            "SELECT * FROM tracking_events WHERE listing_id = ? ORDER BY id ASC",
            (listing["id"],),
        ).fetchall()
        listing["events"] = [row_to_dict(e) for e in events]
        listing["qr_data_url"] = generate_batch_qr_data_url(listing["batch_code"])
        listing["is_verified_recycled"] = listing["status"] == "Recycled & Verified" and bool(listing["recycler_confirmed_at"])
        return listing


@app.get("/api/qr/{batch_code}.png")
def get_qr_png(batch_code: str):
    path = generate_batch_qr_file(batch_code)
    return FileResponse(str(path), media_type="image/png")


@app.get("/api/dashboard/impact")
def get_impact_dashboard():
    """
    Honors Slide 7 Step 8 strictly:
    Processed / recycled kg, earnings, and CO2 savings count ONLY batches
    that have been explicitly confirmed by a recycler ('Recycled & Verified').
    """
    with get_conn() as conn:
        all_rows = conn.execute("SELECT * FROM listings ORDER BY id DESC").fetchall()
        total_listed_kg = 0.0
        verified_recycled_kg = 0.0
        verified_earnings_inr = 0.0
        verified_co2_kg = 0.0
        in_progress_kg = 0.0
        pending_offers_count = conn.execute("SELECT COUNT(*) FROM offers WHERE status = 'Pending'").fetchone()[0]

        by_status: Dict[str, int] = {}
        by_plastic_verified: Dict[str, float] = {}
        by_plastic_pipeline: Dict[str, float] = {}

        for r in all_rows:
            w = float(r["weight_kg"])
            p = r["plastic_type"]
            s = r["status"]
            total_listed_kg += w
            by_status[s] = by_status.get(s, 0) + 1
            by_plastic_pipeline[p] = round(by_plastic_pipeline.get(p, 0.0) + w, 2)

            if s == "Recycled & Verified" and r["recycler_confirmed_at"]:
                verified_recycled_kg += w
                verified_earnings_inr += float(r["final_payout"] or 0.0)
                co2_rate = PLASTIC_MARKET_RATES.get(p, PLASTIC_MARKET_RATES["OTHER"])["co2_per_kg"]
                verified_co2_kg += w * co2_rate
                by_plastic_verified[p] = round(by_plastic_verified.get(p, 0.0) + w, 2)
            else:
                in_progress_kg += w

        user_counts = conn.execute(
            "SELECT role, COUNT(*) AS cnt FROM users GROUP BY role"
        ).fetchall()

        recent_events = conn.execute(
            "SELECT * FROM tracking_events ORDER BY id DESC LIMIT 10"
        ).fetchall()

        return {
            "summary": {
                "verified_recycled_kg": round(verified_recycled_kg, 2),
                "verified_earnings_inr": round(verified_earnings_inr, 2),
                "verified_co2_saved_kg": round(verified_co2_kg, 2),
                "verified_batches": by_status.get("Recycled & Verified", 0),
                "in_progress_kg": round(in_progress_kg, 2),
                "total_listed_kg": round(total_listed_kg, 2),
                "total_batches": len(all_rows),
                "pending_offers": pending_offers_count,
                "active_participants": sum(row["cnt"] for row in user_counts),
            },
            "note": "Processed kg, payout earnings, and CO₂ avoided reflect ONLY batches confirmed by a recycler.",
            "by_status": by_status,
            "by_plastic_verified": by_plastic_verified,
            "by_plastic_pipeline": by_plastic_pipeline,
            "participants_by_role": {row["role"]: row["cnt"] for row in user_counts},
            "recent_events": [row_to_dict(e) for e in recent_events],
        }
