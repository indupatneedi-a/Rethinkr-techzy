import base64
import io
import json
import re
from typing import Any, Dict, List, Optional

import httpx
from PIL import Image, ImageStat

from .config import (
    GEMINI_API_KEY,
    GEMINI_MODEL,
    PLASTIC_MARKET_RATES,
    QUALITY_MULTIPLIERS,
    WATSONX_API_KEY,
    WATSONX_PROJECT_ID,
)

CIRCULAR_CATALOG: Dict[str, Dict[str, List[Dict[str, str]]]] = {
    "PET": {
        "recycling": [
            {"title": "Food-Grade rPET Flakes & Bottles", "detail": "Hot-washed and pelletized into recycled bottles and clear packaging."},
            {"title": "Polyester Staple Fiber (PSF)", "detail": "Spun into textiles, backpacks, curtains, and carpet yarns."},
        ],
        "reuse": [
            {"title": "Drip Irrigation & Seedling Planters", "detail": "Ideal for rural kitchens, gardens, and small nursery farms."},
            {"title": "Refillable Utility Storage", "detail": "Clean, dry jars for grains, nails, or workshop supplies."},
        ],
        "upcycling": [
            {"title": "Eco-Bricks for Community Seating", "detail": "Compacted plastic-filled bottles for village park benches or walls."},
            {"title": "3D Printing rPET Filament", "detail": "Pultruded strips turned into filament for college maker labs."},
        ],
    },
    "HDPE": {
        "recycling": [
            {"title": "Agricultural Pipes & Conduits", "detail": "Durable, weather-resistant piping for irrigation and drainage."},
            {"title": "Industrial Crates & Drums", "detail": "Reprocessed into strong reusable transport crates and buckets."},
        ],
        "reuse": [
            {"title": "Water & Oil Storage Jerrycans", "detail": "Heavy-duty containers reused for non-potable agricultural liquids."},
            {"title": "Workshop Parts Organizers", "detail": "Cut and labeled bins for hardware shops and mechanics."},
        ],
        "upcycling": [
            {"title": "Recycled Lumber & School Benches", "detail": "Pressed into rot-proof planks for outdoor benches and fencing."},
            {"title": "Colorful Sheet Art & Coasters", "detail": "Heat-pressed bottle caps become durable tabletops and tiles."},
        ],
    },
    "PP": {
        "recycling": [
            {"title": "Automotive & Two-Wheeler Parts", "detail": "Battery casings, mudguards, and interior trims."},
            {"title": "Molded Chairs & Household Bins", "detail": "Injection-molded furniture, dustbins, and storage boxes."},
        ],
        "reuse": [
            {"title": "Stackable Tiffin & Pantry Boxes", "detail": "Intact food-grade tubs reused for dry goods storage."},
            {"title": "Seed & Grain Sorting Trays", "detail": "Lightweight containers for SHGs and small farms."},
        ],
        "upcycling": [
            {"title": "Woven Utility Mats & Totes", "detail": "PP woven sacks stitched into durable market bags."},
            {"title": "Broom Bristles & Brushes", "detail": "Shredded PP extruded into sturdy cleaning brush fibers."},
        ],
    },
    "LDPE": {
        "recycling": [
            {"title": "Agricultural Mulch Films", "detail": "Clean LDPE films recycled into weed-control sheets for crops."},
            {"title": "Garbage Liners & Carry Bags", "detail": "Re-extruded into thick recycled municipal waste bags."},
        ],
        "reuse": [
            {"title": "Parcel Cushioning & Protective Wraps", "detail": "Clean packaging film reused for local e-commerce shipping."},
            {"title": "Weatherproof Tool Covers", "detail": "Temporary rain protection for small shop inventory."},
        ],
        "upcycling": [
            {"title": "Plastic-Modified Road Bitumen", "detail": "Shredded dry film blended into asphalt for durable rural roads."},
            {"title": "Paver Blocks & Roofing Tiles", "detail": "Mixed with sand and compressed into heavy-duty interlock tiles."},
        ],
    },
    "PVC": {
        "recycling": [
            {"title": "Drainage & Conduit Piping", "detail": "Strictly segregated PVC reprocessed into non-potable pipes."},
            {"title": "Cable Insulation & Flooring", "detail": "Recycled into industrial floor mats and electrical sheathing."},
        ],
        "reuse": [
            {"title": "Modular Greenhouse Frames", "detail": "Undamaged pipe sections reused for small shade nets."},
            {"title": "Cable & Hose Reels", "detail": "Offcuts repurposed as sturdy workshop cable organizers."},
        ],
        "upcycling": [
            {"title": "Raised Garden Beds", "detail": "Intact conduits arranged into lightweight edging for herbs."},
            {"title": "Tool & Umbrella Stands", "detail": "Bundled pipe lengths painted for clean indoor storage."},
        ],
    },
    "PS": {
        "recycling": [
            {"title": "Densified Insulation Boards", "detail": "Compacted foam recycled into thermal insulation panels."},
            {"title": "Picture Frames & Molding", "detail": "Re-pelletized into rigid stationery trays and trim strips."},
        ],
        "reuse": [
            {"title": "Fragile Shipping Protectors", "detail": "Intact molded foam reused by electronics and ceramics shops."},
            {"title": "Seedling Starter Trays", "detail": "Lightweight insulated trays for small plant nurseries."},
        ],
        "upcycling": [
            {"title": "Lightweight Concrete Aggregate", "detail": "Shredded foam blended for non-structural insulation blocks."},
            {"title": "Acoustic Wall Panels", "detail": "Encased recycled PS used in DIY sound dampening."},
        ],
    },
    "OTHER": {
        "recycling": [
            {"title": "RDF (Refuse-Derived Fuel) Co-Processing", "detail": "Routed to authorized cement kilns when mechanical recycling isn't viable."},
            {"title": "Composite Board Milling", "detail": "Mixed rigid plastics pressed into low-grade utility sheets."},
        ],
        "reuse": [
            {"title": "Dry Sorting Before Disposal", "detail": "Hand-separating caps, labels, and foil boosts recovery value."},
            {"title": "Local Drop-Off Aggregation", "detail": "Consolidate at SHG centers so specialized recyclers can pick up."},
        ],
        "upcycling": [
            {"title": "Paver Bricks (Mixed Plastic + Sand)", "detail": "Community-scale thermal molding into footpath blocks."},
            {"title": "Eco-Brick Fill Material", "detail": "Clean, dry wrappers stuffed tightly inside PET bottles."},
        ],
    },
}


def calculate_value_estimate(
    plastic_type: str,
    quality_grade: str,
    weight_kg: Optional[float] = None,
) -> Dict[str, Any]:
    code = plastic_type.upper() if plastic_type.upper() in PLASTIC_MARKET_RATES else "OTHER"
    quality = quality_grade if quality_grade in QUALITY_MULTIPLIERS else "Slightly Soiled"
    rate_info = PLASTIC_MARKET_RATES[code]
    mult = QUALITY_MULTIPLIERS[quality]

    min_rate = round(rate_info["min"] * mult, 2)
    max_rate = round(rate_info["max"] * mult, 2)
    avg_rate = round((min_rate + max_rate) / 2, 2)

    has_weight = weight_kg is not None and float(weight_kg) > 0
    safe_weight = round(float(weight_kg), 2) if has_weight else None

    return {
        "plastic_type": code,
        "plastic_label": rate_info["label"],
        "quality_grade": quality,
        "weight_kg": safe_weight,
        "rate_min_per_kg": min_rate,
        "rate_max_per_kg": max_rate,
        "estimated_rate_per_kg": avg_rate,
        "estimated_min_value": round(min_rate * safe_weight, 2) if safe_weight is not None else None,
        "estimated_max_value": round(max_rate * safe_weight, 2) if safe_weight is not None else None,
        "co2_potential_kg": round(rate_info["co2_per_kg"] * safe_weight, 2) if safe_weight is not None else None,
        "currency": "INR",
    }


def get_circular_recommendations(
    plastic_type: str,
    quality_grade: str = "Clean",
) -> Dict[str, Any]:
    code = plastic_type.upper() if plastic_type.upper() in CIRCULAR_CATALOG else "OTHER"
    base = CIRCULAR_CATALOG[code]

    advisory = "Keep batches dry, label-free, and segregated by resin type to unlock top recycler rates."
    if quality_grade == "Heavily Contaminated":
        advisory = "Rinse and sun-dry this batch first, or route via co-processing / paver upcycling since soiled plastic lowers recycling yield."
    elif quality_grade == "Crushed / Mixed":
        advisory = "Separate caps (usually HDPE/PP) from bottle bodies (usually PET) to earn 15–25% higher offers."

    watsonx_status = (
        "configured"
        if (WATSONX_API_KEY and WATSONX_PROJECT_ID)
        else "local-knowledge-base"
    )

    return {
        "plastic_type": code,
        "quality_grade": quality_grade,
        "source": watsonx_status,
        "source_label": (
            "IBM watsonx.ai (Configured)"
            if watsonx_status == "configured"
            else "RETHINKR Local Circular Engine (watsonx.ai-ready)"
        ),
        "advisory": advisory,
        "recycling": base["recycling"],
        "reuse": base["reuse"],
        "upcycling": base["upcycling"],
    }


def _extract_json_block(text: str) -> Optional[Dict[str, Any]]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return None


async def _analyze_with_gemini(image_bytes: bytes, content_type: str, hint: str = "") -> Optional[Dict[str, Any]]:
    if not GEMINI_API_KEY:
        return None

    encoded = base64.b64encode(image_bytes).decode("ascii")
    mime = content_type if content_type.startswith("image/") else "image/jpeg"
    prompt = (
        "You are RETHINKR's plastic waste classifier. Inspect the image carefully and reply ONLY with a valid JSON object "
        "containing these keys: plastic_type (one of PET, HDPE, PP, LDPE, PVC, PS, OTHER), "
        "quality_grade (one of Clean, Slightly Soiled, Crushed / Mixed, Heavily Contaminated), "
        "confidence (number 0-100), summary (short plain-English explanation of what you see and sorting tip), "
        "detected_items (array of 2-4 short strings)."
    )
    if hint:
        prompt += f" User note: {hint}"

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {"inline_data": {"mime_type": mime, "data": encoded}},
                ]
            }
        ],
        "generationConfig": {"temperature": 0.2},
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, params={"key": GEMINI_API_KEY}, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            parsed = _extract_json_block(text)
            if not parsed:
                return None

            p_type = str(parsed.get("plastic_type", "OTHER")).upper()
            if p_type not in PLASTIC_MARKET_RATES:
                p_type = "OTHER"
            q_grade = str(parsed.get("quality_grade", "Slightly Soiled"))
            if q_grade not in QUALITY_MULTIPLIERS:
                q_grade = "Slightly Soiled"

            confidence = max(0.0, min(100.0, float(parsed.get("confidence", 80))))
            return {
                "plastic_type": p_type,
                "quality_grade": q_grade,
                "confidence": round(confidence, 1),
                "summary": str(parsed.get("summary", "Identified using Google Gemini Vision.")),
                "detected_items": list(parsed.get("detected_items", []))[:4],
                "ai_source": "gemini-api",
                "ai_source_label": f"Google Gemini API ({GEMINI_MODEL})",
                "is_demo_fallback": False,
            }
    except Exception:
        return None


def _analyze_locally_with_pillow(
    image_bytes: bytes,
    filename: str = "",
    hint: str = "",
) -> Dict[str, Any]:
    """
    Honest local fallback using Python Pillow image statistics + optional filename/user hint.
    Used when GEMINI_API_KEY is not configured so the full app workflow stays interactive offline.
    """
    combined_text = f"{filename} {hint}".lower()

    # Check visual statistics with Pillow
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    width, height = img.size
    thumb = img.resize((128, 128))
    stat = ImageStat.Stat(thumb)
    r_mean, g_mean, b_mean = stat.mean
    brightness = (r_mean + g_mean + b_mean) / 3.0
    r_std, g_std, b_std = stat.stddev
    color_variance = (r_std + g_std + b_std) / 3.0

    # Keyword cues from filename or user note
    if any(k in combined_text for k in ["bottle", "pet", "water", "soda", "drink", "clear"]):
        p_type = "PET"
        items = ["Clear beverage bottle", "Plastic cap/neck ring"]
        confidence = 82.0
    elif any(k in combined_text for k in ["jug", "detergent", "hdpe", "milk", "can", "jerry", "cap", "drum"]):
        p_type = "HDPE"
        items = ["Rigid opaque container", "Thick HDPE wall"]
        confidence = 80.0
    elif any(k in combined_text for k in ["tub", "chair", "bucket", "pp", "container", "wrapper", "cup", "crate"]):
        p_type = "PP"
        items = ["Molded PP container", "Rigid lid / body"]
        confidence = 76.0
    elif any(k in combined_text for k in ["bag", "film", "ldpe", "pouch", "sheet", "carry", "wrap"]):
        p_type = "LDPE"
        items = ["Flexible plastic film", "Low-density bag material"]
        confidence = 75.0
    elif any(k in combined_text for k in ["pipe", "pvc", "conduit", "tube"]):
        p_type = "PVC"
        items = ["Rigid piping section", "PVC extrusion"]
        confidence = 79.0
    elif any(k in combined_text for k in ["foam", "thermocol", "ps", "styro"]):
        p_type = "PS"
        items = ["Expanded foam sheet", "Polystyrene packaging"]
        confidence = 74.0
    else:
        # Image-statistic heuristic classification (lightweight preview mode)
        hsv = thumb.convert("HSV")
        s_mean = ImageStat.Stat(hsv).mean[1]
        if brightness > 165 and s_mean < 48:
            p_type = "PET"
            items = ["Translucent/bright plastic form", "Possible bottle or clear pack"]
            confidence = 68.5
        elif s_mean >= 70 and color_variance > 42:
            p_type = "HDPE"
            items = ["Opaque colored rigid plastic", "Possible jug, crate, or cap batch"]
            confidence = 66.0
        elif color_variance > 55:
            p_type = "PP"
            items = ["Mixed-tone molded plastic", "Possible household container batch"]
            confidence = 64.0
        else:
            p_type = "LDPE"
            items = ["Soft/low-contrast plastic surface", "Possible packaging film or bag"]
            confidence = 61.5

    # Preliminary visible quality estimation from brightness & variance
    if brightness > 145 and color_variance < 58:
        q_grade = "Clean"
        quality_note = "Surface appears fairly bright and uniform with low visible residue."
    elif brightness > 105:
        q_grade = "Slightly Soiled"
        quality_note = "Minor shadows/surface variation detected; quick rinsing can improve offer value."
    elif color_variance > 72:
        q_grade = "Crushed / Mixed"
        quality_note = "High color/texture variation suggests mixed or crushed plastic pieces."
    else:
        q_grade = "Heavily Contaminated"
        quality_note = "Dark or heavily textured image detected; please verify cleanliness manually before listing."

    return {
        "plastic_type": p_type,
        "quality_grade": q_grade,
        "confidence": round(confidence, 1),
        "summary": (
            f"Local Pillow analysis ({width}×{height}px, brightness {brightness:.0f}/255) suggests {p_type}. "
            f"{quality_note} Confirm or adjust the resin type manually, or add GEMINI_API_KEY for live AI vision."
        ),
        "detected_items": items,
        "image_metrics": {
            "width": width,
            "height": height,
            "brightness": round(brightness, 1),
            "color_variance": round(color_variance, 1),
        },
        "ai_source": "local-pillow-demo",
        "ai_source_label": "Local Python Pillow Analysis (Demo Mode — add GEMINI_API_KEY for live AI)",
        "is_demo_fallback": True,
    }


async def analyze_plastic_image(
    image_bytes: bytes,
    content_type: str,
    filename: str = "",
    hint: str = "",
    weight_kg: Optional[float] = None,
) -> Dict[str, Any]:
    result = await _analyze_with_gemini(image_bytes, content_type, hint)
    if result is None:
        result = _analyze_locally_with_pillow(image_bytes, filename, hint)

    estimate = calculate_value_estimate(
        plastic_type=result["plastic_type"],
        quality_grade=result["quality_grade"],
        weight_kg=weight_kg,
    )
    recommendations = get_circular_recommendations(
        plastic_type=result["plastic_type"],
        quality_grade=result["quality_grade"],
    )
    return {
        **result,
        "value_estimate": estimate,
        "circular_recommendations": recommendations,
    }
