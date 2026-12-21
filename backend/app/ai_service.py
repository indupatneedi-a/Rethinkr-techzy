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


UNCERTAIN_TYPE = "UNCERTAIN"
UNCERTAIN_CONFIDENCE_THRESHOLD = 65.0

# Shared deterministic keyword rules (aligned with browser demo mode)
KEYWORD_RULES = [
    ("PET", re.compile(r"\b(pet|water bottle|beverage bottle|soda bottle|soft drink bottle|mineral water|clear bottle|rpet)\b", re.I), ["Keyword cue matching PET beverage packaging"]),
    ("HDPE", re.compile(r"\b(hdpe|detergent jug|detergent bottle|milk jug|milk can|jerrycan|jerry can|bleach bottle|shampoo bottle|hdpe drum)\b", re.I), ["Keyword cue matching rigid HDPE container"]),
    ("PP", re.compile(r"\b(pp|polypropylene|yogurt tub|food tub|pp container|plastic chair|woven sack|ice cream tub)\b", re.I), ["Keyword cue matching molded PP item"]),
    ("LDPE", re.compile(r"\b(ldpe|shrink wrap|cling wrap|mulch film|bubble wrap|plastic film|carry bag|polythene bag)\b", re.I), ["Keyword cue matching flexible LDPE film"]),
    ("PVC", re.compile(r"\b(pvc|pvc pipe|conduit pipe|upvc|cpvc|drainage pipe)\b", re.I), ["Keyword cue matching rigid PVC piping"]),
    ("PS", re.compile(r"\b(ps|polystyrene|thermocol|styrofoam|eps foam)\b", re.I), ["Keyword cue matching polystyrene foam"]),
]


def get_active_model_key() -> str:
    if GEMINI_API_KEY:
        return f"gemini:{GEMINI_MODEL}:v2"
    return "local-pillow-demo:deterministic-v2"


async def _analyze_with_gemini(image_bytes: bytes, content_type: str, hint: str = "") -> Optional[Dict[str, Any]]:
    if not GEMINI_API_KEY:
        return None

    encoded = base64.b64encode(image_bytes).decode("ascii")
    mime = content_type if content_type.startswith("image/") else "image/jpeg"
    prompt = (
        "You are RETHINKR's plastic waste classifier. Inspect the image conservatively and reply ONLY with a valid JSON object "
        "containing these keys: plastic_type (one of PET, HDPE, PP, LDPE, PVC, PS, OTHER, UNCERTAIN), "
        "quality_grade (one of Clean, Slightly Soiled, Crushed / Mixed, Heavily Contaminated), "
        "confidence (number 0-100), summary (short plain-English explanation of what you see and why it is certain or uncertain), "
        "detected_items (array of 2-4 short strings). "
        "If the item lacks a visible resin code (#1-#7) or unmistakable packaging form (for example: an unmarked pen cap, smooth fragment, blurry/dark photo, or non-plastic object), "
        "return plastic_type as UNCERTAIN and confidence below 60 instead of guessing."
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
        "generationConfig": {"temperature": 0.0, "topK": 1},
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

            raw_type = str(parsed.get("plastic_type", UNCERTAIN_TYPE)).upper().strip()
            confidence = max(0.0, min(100.0, float(parsed.get("confidence", 0))))
            is_uncertain = raw_type not in PLASTIC_MARKET_RATES or raw_type == UNCERTAIN_TYPE or confidence < UNCERTAIN_CONFIDENCE_THRESHOLD
            p_type = UNCERTAIN_TYPE if is_uncertain else raw_type

            q_grade = str(parsed.get("quality_grade", "Slightly Soiled"))
            if q_grade not in QUALITY_MULTIPLIERS:
                q_grade = "Slightly Soiled"

            summary = str(parsed.get("summary", "Identified using Google Gemini Vision."))
            if is_uncertain and "uncertain" not in summary.lower():
                summary = f"Plastic type uncertain. {summary} Please verify the resin code (#1–#7) manually."

            return {
                "plastic_type": p_type,
                "is_uncertain": is_uncertain,
                "quality_grade": q_grade,
                "confidence": round(confidence, 1),
                "summary": summary,
                "detected_items": list(parsed.get("detected_items", []))[:4],
                "ai_source": "gemini-api",
                "ai_source_label": f"Google Gemini API ({GEMINI_MODEL}, temp=0)",
                "model_key": f"gemini:{GEMINI_MODEL}:v2",
                "is_demo_fallback": False,
                "is_simulated": False,
            }
    except Exception:
        return None


def _analyze_locally_with_pillow(
    image_bytes: bytes,
    filename: str = "",
    hint: str = "",
) -> Dict[str, Any]:
    """
    Deterministic local demo fallback using Python Pillow image properties + explicit text hints.
    Does NOT guess plastic polymers from brightness, saturation, or color variance because
    those metrics cannot reliably distinguish polymer resins (PET, HDPE, PP, LDPE, PVC, PS).
    """
    combined_text = f"{filename} {hint}".replace("_", " ").replace("-", " ").strip()

    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    width, height = img.size
    thumb = img.resize((128, 128))
    stat = ImageStat.Stat(thumb)
    r_mean, g_mean, b_mean = stat.mean
    brightness = (r_mean + g_mean + b_mean) / 3.0
    r_std, g_std, b_std = stat.stddev
    color_variance = (r_std + g_std + b_std) / 3.0

    # Preliminary visible condition estimation (purely deterministic image brightness/variance)
    if brightness > 145 and color_variance < 58:
        q_grade = "Clean"
        quality_note = "Surface appears bright and uniform with low visible residue."
    elif brightness > 105:
        q_grade = "Slightly Soiled"
        quality_note = "Minor surface/lighting variation detected."
    elif color_variance > 72:
        q_grade = "Crushed / Mixed"
        quality_note = "High color/texture variation detected."
    else:
        q_grade = "Heavily Contaminated"
        quality_note = "Dark or heavily textured image detected."

    # Check unambiguous explicit keyword cues only (no random or brightness-based polymer guessing)
    matched_type: Optional[str] = None
    matched_items: List[str] = []
    if combined_text:
        for p_code, pattern, items in KEYWORD_RULES:
            if pattern.search(combined_text):
                matched_type = p_code
                matched_items = items
                break

    if matched_type is not None:
        return {
            "plastic_type": matched_type,
            "is_uncertain": False,
            "quality_grade": q_grade,
            "confidence": None,
            "summary": (
                f"Simulated Demo Mode match: explicit text cue suggests {matched_type}. "
                f"{quality_note} Image pixels alone were not used to verify the polymer — "
                f"please confirm the resin code (#1–#7) manually, or add GEMINI_API_KEY for vision analysis."
            ),
            "detected_items": [
                *matched_items,
                f"Image dimensions: {width}×{height} px",
                "Simulated keyword match (not verified)",
            ],
            "image_metrics": {
                "width": width,
                "height": height,
                "brightness": round(brightness, 1),
                "color_variance": round(color_variance, 1),
            },
            "ai_source": "local-pillow-demo",
            "ai_source_label": "Demo Mode — Simulated Keyword Match (Not Verified)",
            "model_key": "local-pillow-demo:deterministic-v2",
            "is_demo_fallback": True,
            "is_simulated": True,
        }

    return {
        "plastic_type": UNCERTAIN_TYPE,
        "is_uncertain": True,
        "quality_grade": q_grade,
        "confidence": None,
        "summary": (
            f"Plastic type uncertain. This image ({width}×{height} px) does not provide enough reliable evidence "
            f"to identify the polymer in Demo Mode — basic color/brightness statistics cannot distinguish resins "
            f"such as PET, HDPE, PP, LDPE, PVC, or PS. Please select the plastic type manually using its resin code (#1–#7), "
            f"or configure a live vision model (GEMINI_API_KEY)."
        ),
        "detected_items": [
            f"Image dimensions: {width}×{height} px",
            "No visible resin code or unambiguous text cue",
            "Manual plastic type selection required",
        ],
        "image_metrics": {
            "width": width,
            "height": height,
            "brightness": round(brightness, 1),
            "color_variance": round(color_variance, 1),
        },
        "ai_source": "local-pillow-demo",
        "ai_source_label": "Demo Mode — Simulated Local Analysis (Not Verified)",
        "model_key": "local-pillow-demo:deterministic-v2",
        "is_demo_fallback": True,
        "is_simulated": True,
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

    if result.get("is_uncertain") or result.get("plastic_type") == UNCERTAIN_TYPE:
        return {
            **result,
            "plastic_type": UNCERTAIN_TYPE,
            "is_uncertain": True,
            "value_estimate": None,
            "circular_recommendations": None,
        }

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
