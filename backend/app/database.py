import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from .ai_service import calculate_value_estimate, get_circular_recommendations
from .config import DATABASE_PATH
from .qr_service import generate_batch_qr_file


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def get_conn():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                phone TEXT DEFAULT '',
                role TEXT NOT NULL CHECK (role IN ('household', 'shop', 'collector', 'recycler', 'buyer', 'shg', 'municipality')),
                location TEXT NOT NULL,
                organization TEXT DEFAULT '',
                accepted_materials TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS listings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                batch_code TEXT UNIQUE NOT NULL,
                seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                plastic_type TEXT NOT NULL,
                quality_grade TEXT NOT NULL,
                weight_kg REAL NOT NULL CHECK (weight_kg > 0),
                estimated_min_value REAL NOT NULL,
                estimated_max_value REAL NOT NULL,
                estimated_rate_per_kg REAL NOT NULL,
                ai_confidence REAL NOT NULL DEFAULT 0,
                ai_source TEXT NOT NULL DEFAULT 'local-pillow-demo',
                ai_summary TEXT DEFAULT '',
                circular_recommendations_json TEXT DEFAULT '{}',
                location TEXT NOT NULL,
                image_path TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Listed',
                accepted_offer_id INTEGER,
                assigned_collector_id INTEGER REFERENCES users(id),
                pickup_mode TEXT DEFAULT 'Collector Pickup',
                pickup_notes TEXT DEFAULT '',
                final_payout REAL,
                recycler_confirmed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS offers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                rate_per_kg REAL NOT NULL CHECK (rate_per_kg > 0),
                total_amount REAL NOT NULL,
                pickup_preference TEXT NOT NULL DEFAULT 'Collector Pickup',
                message TEXT DEFAULT '',
                status TEXT NOT NULL DEFAULT 'Pending',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tracking_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                batch_code TEXT NOT NULL,
                stage TEXT NOT NULL,
                actor_name TEXT NOT NULL,
                actor_role TEXT NOT NULL,
                location TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS scan_cache (
                cache_key TEXT PRIMARY KEY,
                image_hash TEXT NOT NULL,
                model_key TEXT NOT NULL,
                hint_normalized TEXT NOT NULL,
                result_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        # Seed demo data only if users table is empty
        count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count == 0:
            _seed_data(conn)


def _seed_data(conn: sqlite3.Connection) -> None:
    now = datetime.now(timezone.utc)
    def ago(days: float) -> str:
        return (now - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")

    users_seed = [
        ("Indu Seetala Patneedi", "indu@rethinkr.local", "+91 6281433584", "household", "Patavala Village, Kakinada", "Team TechZy Household", "", ago(15)),
        ("Lakshmi Kirana Store", "lakshmi.shop@rethinkr.local", "+91 9848011223", "shop", "Pydah College Road, Kakinada", "Lakshmi General & Kirana", "", ago(14)),
        ("Surya Women SHG", "surya.shg@rethinkr.local", "+91 9866223344", "shg", "Rajahmundry Rural", "Surya Eco Self-Help Group", "", ago(12)),
        ("Ramesh Eco Collector", "ramesh.collector@rethinkr.local", "+91 9440112255", "collector", "Kakinada & Samalkota", "GreenRoute Collection", "PET,HDPE,PP,LDPE", ago(11)),
        ("Godavari Polymer Recyclers", "ops@godavarirecyclers.local", "+91 9701223366", "recycler", "Visakhapatnam Industrial Estate", "Godavari Polymer Recyclers Pvt Ltd", "PET,HDPE,PP", ago(10)),
        ("Coastal Upcycle Traders", "buy@coastalupcycle.local", "+91 9177445588", "buyer", "Kakinada Port Area", "Coastal Upcycle Hub", "PET,LDPE,PP,OTHER", ago(9)),
        ("Kakinada Eco Cell", "ecocell@kmc.local", "+91 8842350011", "municipality", "Kakinada Municipal Limits", "Smart Governance Eco Desk", "PET,HDPE,PP,LDPE,PVC,PS,OTHER", ago(8)),
    ]

    conn.executemany(
        """
        INSERT INTO users (name, email, phone, role, location, organization, accepted_materials, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        users_seed,
    )

    user_rows = {row["email"]: row["id"] for row in conn.execute("SELECT id, email FROM users").fetchall()}
    indu_id = user_rows["indu@rethinkr.local"]
    shop_id = user_rows["lakshmi.shop@rethinkr.local"]
    shg_id = user_rows["surya.shg@rethinkr.local"]
    collector_id = user_rows["ramesh.collector@rethinkr.local"]
    recycler_id = user_rows["ops@godavarirecyclers.local"]
    buyer_id = user_rows["buy@coastalupcycle.local"]

    def make_listing(
        batch_code: str,
        seller_id: int,
        title: str,
        plastic_type: str,
        quality_grade: str,
        weight_kg: float,
        confidence: float,
        ai_summary: str,
        location: str,
        notes: str,
        status: str,
        created_days_ago: float,
        assigned_collector_id=None,
        pickup_mode: str = "Collector Pickup",
        pickup_notes: str = "",
        final_payout=None,
        confirmed_days_ago=None,
    ) -> int:
        est = calculate_value_estimate(plastic_type, quality_grade, weight_kg)
        recs = get_circular_recommendations(plastic_type, quality_grade)
        created_at = ago(created_days_ago)
        confirmed_at = ago(confirmed_days_ago) if confirmed_days_ago is not None else None
        updated_at = confirmed_at or ago(max(0.2, created_days_ago - 0.5))
        cur = conn.execute(
            """
            INSERT INTO listings (
                batch_code, seller_id, title, plastic_type, quality_grade, weight_kg,
                estimated_min_value, estimated_max_value, estimated_rate_per_kg,
                ai_confidence, ai_source, ai_summary, circular_recommendations_json,
                location, image_path, notes, status, assigned_collector_id,
                pickup_mode, pickup_notes, final_payout, recycler_confirmed_at,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                batch_code, seller_id, title, plastic_type, quality_grade, weight_kg,
                est["estimated_min_value"], est["estimated_max_value"], est["estimated_rate_per_kg"],
                confidence, "seed-demo", ai_summary, json.dumps(recs),
                location, notes, status, assigned_collector_id,
                pickup_mode, pickup_notes, final_payout, confirmed_at,
                created_at, updated_at,
            ),
        )
        generate_batch_qr_file(batch_code)
        return cur.lastrowid

    # Batch 1: Recycled & Verified (counts in Impact Dashboard!)
    l1 = make_listing(
        "RTK-2026-1001", indu_id,
        "Clean Drinking Water PET Bottles", "PET", "Clean", 18.5, 92.0,
        "Sorted clear PET bottles rinsed and crushed to reduce volume.",
        "Patavala Village, Kakinada", "Collected near village bus-stop clean-up drive.",
        "Recycled & Verified", 10, collector_id, "Collector Pickup",
        "Morning pickup completed near village road.", 536.50, 3,
    )
    o1 = conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Accepted', ?)""",
        (l1, recycler_id, 29.0, 536.50, "Collector Pickup", "Clean baled PET qualifies for our rPET flake line.", ago(9)),
    ).lastrowid
    conn.execute("UPDATE listings SET accepted_offer_id = ? WHERE id = ?", (o1, l1))

    # Batch 2: Recycled & Verified (SHG HDPE jugs)
    l2 = make_listing(
        "RTK-2026-1002", shg_id,
        "Detergent & Milk HDPE Containers", "HDPE", "Clean", 32.0, 89.5,
        "Rigid colored HDPE jugs, caps sorted separately.",
        "Rajahmundry Rural", "Bundled by 12 SHG member households.",
        "Recycled & Verified", 8, collector_id, "Collector Pickup",
        "Weighed digitally at SHG collection shed.", 1216.00, 1.5,
    )
    o2 = conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Accepted', ?)""",
        (l2, recycler_id, 38.0, 1216.00, "Collector Pickup", "Excellent HDPE grade for pipe extrusion.", ago(7)),
    ).lastrowid
    conn.execute("UPDATE listings SET accepted_offer_id = ? WHERE id = ?", (o2, l2))

    # Batch 3: In transit / Picked Up (NOT yet counted in Recycled totals!)
    l3 = make_listing(
        "RTK-2026-1003", shop_id,
        "Retail PP Beverage & Food Tubs", "PP", "Slightly Soiled", 24.0, 84.0,
        "Rigid polypropylene crates and food containers from store deliveries.",
        "Pydah College Road, Kakinada", "Stacked behind shop shutter for easy loading.",
        "Picked Up", 4, collector_id, "Collector Pickup",
        "Picked up by Ramesh Eco Collector en route to Visakhapatnam.", None, None,
    )
    o3 = conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Accepted', ?)""",
        (l3, recycler_id, 23.0, 552.00, "Collector Pickup", "Ready to process once delivered and weighed.", ago(3.5)),
    ).lastrowid
    conn.execute("UPDATE listings SET accepted_offer_id = ? WHERE id = ?", (o3, l3))

    # Batch 4: Listed with pending offers
    l4 = make_listing(
        "RTK-2026-1004", indu_id,
        "Clear PET Bottles from College Canteen", "PET", "Clean", 14.0, 90.0,
        "Collected after campus event; mostly transparent 500ml and 1L PET bottles.",
        "Pydah College Area, Kakinada", "Available for pickup after 4 PM.",
        "Listed", 2, None, "Collector Pickup", "", None, None,
    )
    conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)""",
        (l4, recycler_id, 28.0, 392.00, "Collector Pickup", "We can route our Kakinada van tomorrow morning.", ago(1.2)),
    )
    conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)""",
        (l4, buyer_id, 26.5, 371.00, "Buyer Pickup", "Immediate UPI payment upon weighing.", ago(0.9)),
    )

    # Batch 5: Listed LDPE packaging film
    l5 = make_listing(
        "RTK-2026-1005", shop_id,
        "Clean LDPE Packaging Shrink Wrap", "LDPE", "Clean", 20.0, 79.0,
        "Dry transparent shrink-wrap film stripped from carton pallets.",
        "Pydah College Road, Kakinada", "Kept dry indoors inside two woven sacks.",
        "Listed", 1.5, None, "Seller Drop-off", "", None, None,
    )
    conn.execute(
        """INSERT INTO offers (listing_id, buyer_id, rate_per_kg, total_amount, pickup_preference, message, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)""",
        (l5, buyer_id, 18.0, 360.00, "Buyer Pickup", "Suitable for agricultural mulch recycling.", ago(0.6)),
    )

    # Batch 6: Listed HDPE mixed caps
    l6 = make_listing(
        "RTK-2026-1006", shg_id,
        "Sorted Colorful HDPE Bottle Caps", "HDPE", "Crushed / Mixed", 11.5, 81.5,
        "Pre-sorted rigid bottle caps ready for upcycled sheet pressing.",
        "Rajahmundry Rural", "Zero metal rings mixed in.",
        "Listed", 0.8, None, "Collector Pickup", "", None, None,
    )

    # Seed tracking events for full QR Plastic Impact Passports
    events = [
        (l1, "RTK-2026-1001", "Batch Listed & Scanned", "Indu Seetala Patneedi", "household", "Patavala Village, Kakinada", "AI verified 18.5 kg clean PET bottles.", ago(10)),
        (l1, "RTK-2026-1001", "Offer Accepted", "Indu Seetala Patneedi", "household", "Patavala Village, Kakinada", "Accepted ₹29/kg offer from Godavari Polymer Recyclers.", ago(8.8)),
        (l1, "RTK-2026-1001", "Collector Assigned", "Ramesh Eco Collector", "collector", "Kakinada & Samalkota", "Pickup scheduled for morning slot.", ago(7.5)),
        (l1, "RTK-2026-1001", "Picked Up", "Ramesh Eco Collector", "collector", "Patavala Village, Kakinada", "Loaded 18.5 kg sealed sacks with QR tag attached.", ago(6.5)),
        (l1, "RTK-2026-1001", "Delivered to Recycler", "Ramesh Eco Collector", "collector", "Visakhapatnam Industrial Estate", "Handed over to receiving gate #2.", ago(4.2)),
        (l1, "RTK-2026-1001", "Recycled & Verified", "Godavari Polymer Recyclers", "recycler", "Visakhapatnam Industrial Estate", "Confirmed weight 18.5 kg processed into rPET flakes. Payout released: ₹536.50.", ago(3)),

        (l2, "RTK-2026-1002", "Batch Listed & Scanned", "Surya Women SHG", "shg", "Rajahmundry Rural", "AI verified 32.0 kg clean HDPE containers.", ago(8)),
        (l2, "RTK-2026-1002", "Offer Accepted", "Surya Women SHG", "shg", "Rajahmundry Rural", "Accepted ₹38/kg offer from Godavari Polymer Recyclers.", ago(6.8)),
        (l2, "RTK-2026-1002", "Collector Assigned", "Ramesh Eco Collector", "collector", "Rajahmundry Rural", "SHG pickup assigned.", ago(5.2)),
        (l2, "RTK-2026-1002", "Picked Up", "Ramesh Eco Collector", "collector", "Rajahmundry Rural", "Collected and tagged 32.0 kg HDPE.", ago(4.0)),
        (l2, "RTK-2026-1002", "Delivered to Recycler", "Ramesh Eco Collector", "collector", "Visakhapatnam Industrial Estate", "Delivered to sorting bay.", ago(2.4)),
        (l2, "RTK-2026-1002", "Recycled & Verified", "Godavari Polymer Recyclers", "recycler", "Visakhapatnam Industrial Estate", "Verified 32.0 kg HDPE shredded for irrigation pipes. Payout: ₹1,216.00.", ago(1.5)),

        (l3, "RTK-2026-1003", "Batch Listed & Scanned", "Lakshmi Kirana Store", "shop", "Pydah College Road, Kakinada", "Listed 24.0 kg slightly soiled PP tubs.", ago(4)),
        (l3, "RTK-2026-1003", "Offer Accepted", "Lakshmi Kirana Store", "shop", "Pydah College Road, Kakinada", "Accepted ₹23/kg offer from Godavari Polymer Recyclers.", ago(3.2)),
        (l3, "RTK-2026-1003", "Collector Assigned", "Ramesh Eco Collector", "collector", "Kakinada", "Assigned local pickup route.", ago(2.2)),
        (l3, "RTK-2026-1003", "Picked Up", "Ramesh Eco Collector", "collector", "Pydah College Road, Kakinada", "Loaded into collection van; en route to recycler.", ago(1.0)),

        (l4, "RTK-2026-1004", "Batch Listed & Scanned", "Indu Seetala Patneedi", "household", "Pydah College Area, Kakinada", "AI verified 14.0 kg clean PET bottles. Awaiting offer selection.", ago(2)),
        (l5, "RTK-2026-1005", "Batch Listed & Scanned", "Lakshmi Kirana Store", "shop", "Pydah College Road, Kakinada", "Listed 20.0 kg clean LDPE film.", ago(1.5)),
        (l6, "RTK-2026-1006", "Batch Listed & Scanned", "Surya Women SHG", "shg", "Rajahmundry Rural", "Listed 11.5 kg sorted HDPE caps.", ago(0.8)),
    ]
    conn.executemany(
        """
        INSERT INTO tracking_events (listing_id, batch_code, stage, actor_name, actor_role, location, notes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        events,
    )


def row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return dict(row) if row is not None else {}


def get_cached_scan(conn: sqlite3.Connection, cache_key: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(
        "SELECT result_json FROM scan_cache WHERE cache_key = ?",
        (cache_key,),
    ).fetchone()
    if not row:
        return None
    try:
        return json.loads(row["result_json"])
    except (json.JSONDecodeError, TypeError):
        return None


def save_cached_scan(
    conn: sqlite3.Connection,
    cache_key: str,
    image_hash: str,
    model_key: str,
    hint_normalized: str,
    result: Dict[str, Any],
) -> None:
    conn.execute(
        """
        INSERT OR REPLACE INTO scan_cache (cache_key, image_hash, model_key, hint_normalized, result_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (cache_key, image_hash, model_key, hint_normalized, json.dumps(result), utc_now_iso()),
    )


def list_smart_buyer_matches(conn: sqlite3.Connection, plastic_type: str, weight_kg: Optional[float] = None) -> List[Dict[str, Any]]:
    buyers = conn.execute(
        """
        SELECT id, name, role, location, organization, phone, accepted_materials
        FROM users
        WHERE role IN ('recycler', 'buyer', 'municipality')
        ORDER BY id ASC
        """
    ).fetchall()

    matches: List[Dict[str, Any]] = []
    for b in buyers:
        materials = [m.strip().upper() for m in (b["accepted_materials"] or "").split(",") if m.strip()]
        accepts = plastic_type.upper() in materials or "OTHER" in materials
        score = 60
        if plastic_type.upper() in materials:
            score += 30
        if b["role"] == "recycler":
            score += 8
        elif b["role"] == "buyer":
            score += 5
        if weight_kg is not None and weight_kg >= 15 and b["role"] == "recycler":
            score += 2
        score = min(99, score)
        if accepts:
            matches.append({
                "id": b["id"],
                "name": b["name"],
                "role": b["role"],
                "organization": b["organization"],
                "location": b["location"],
                "phone": b["phone"],
                "accepted_materials": materials,
                "match_score": score,
                "match_reason": (
                    f"Actively buys {plastic_type.upper()} • Direct recycling partner"
                    if b["role"] == "recycler"
                    else f"Accepts {plastic_type.upper()} • Fast local offer"
                ),
            })

    matches.sort(key=lambda item: item["match_score"], reverse=True)
    return matches
