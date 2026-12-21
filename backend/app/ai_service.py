import base64
import json
import re
from typing import Any, Dict, List, Optional

import httpx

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
    quality_grade: Optional[str] = None,
    weight_kg: Optional[float] = None,
) -> Dict[str, Any]:
    code = plastic_type.upper() if plastic_type.upper() in PLASTIC_MARKET_RATES else "OTHER"
    has_supported_condition = bool(quality_grade and quality_grade in QUALITY_MULTIPLIERS)
    rate_info = PLASTIC_MARKET_RATES[code]
    mult = QUALITY_MULTIPLIERS[quality_grade] if has_supported_condition else 1.0

    min_rate = round(rate_info["min"] * mult, 2)
    max_rate = round(rate_info["max"] * mult, 2)
    avg_rate = round((min_rate + max_rate) / 2, 2)

    has_weight = weight_kg is not None and float(weight_kg) > 0
    safe_weight = round(float(weight_kg), 2) if has_weight else None

    return {
        "plastic_type": code,
        "plastic_label": rate_info["label"],
        "quality_grade": quality_grade if has_supported_condition else None,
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
CONFIDENCE_LEVELS = ("High", "Medium", "Low", "Uncertain")
SUPPORTED_RATE_CONFIDENCE_LEVELS = {"High", "Medium"}
CONDITION_OPTIONS = ("Clean", "Slightly Soiled", "Crushed / Mixed", "Heavily Contaminated", "Unknown")

ANALYSIS_PROMPT = (
    "You are RETHINKR's automated plastic resin identification system.\n"
    "Analyze the ACTUAL uploaded image carefully using visible evidence only:\n"
    "1. Recycling symbols (chasing-arrows triangle) and embossed/printed resin identification codes "
    "(1/PET/PETE, 2/HDPE, 3/PVC/V, 4/LDPE, 5/PP, 6/PS, 7/OTHER).\n"
    "2. Explicit material markings or abbreviations (for example: >PP<, >HDPE<, >PET<, >PE-LD<, >PS<, >PVC<).\n"
    "3. Secondary visual cues such as packaging form, translucency, rigidity, surface finish, seams, or foam structure.\n\n"
    "Strict reliability rules:\n"
    "- Prioritize accuracy over always returning a plastic type.\n"
    "- If a readable recycling symbol / resin code / material marking is clearly visible, use it as strong evidence "
    "and quote it exactly in `resin_code`. Never invent or guess a recycling code if it is not clearly legible.\n"
    "- Do NOT assign `High` confidence based only on object shape, color, or appearance. "
    "`High` requires a clearly readable resin code or explicit material marking.\n"
    "- `Medium` may be used only for unmistakable, standardized packaging where polymer identity is strongly supported "
    "by multiple visual features (e.g., clear ribbed PET beverage bottle with neck ring).\n"
    "- For unmarked, ambiguous, blurry, dark, partial, or non-plastic items (such as an unmarked pen cap or loose fragment), "
    "return `plastic_type`: \"UNCERTAIN\", `confidence_level`: \"Uncertain\" (or \"Low\" only if there is weak indirect evidence), "
    "and `resin_code`: null.\n"
    "- For `detected_condition`, report one of Clean, Slightly Soiled, Crushed / Mixed, Heavily Contaminated ONLY if "
    "clearly visible in the photo; otherwise return \"Unknown\".\n"
    "- Keep `visual_evidence` strictly factual (2-4 concise observations of what is actually seen in the photo).\n"
    "- Keep `explanation` brief (1-2 sentences) explaining why the identification was made or why it is uncertain."
)

GEMINI_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "plastic_type": {
            "type": "STRING",
            "enum": ["PET", "HDPE", "PVC", "LDPE", "PP", "PS", "OTHER", "UNCERTAIN"],
        },
        "confidence_level": {
            "type": "STRING",
            "enum": ["High", "Medium", "Low", "Uncertain"],
        },
        "resin_code": {
            "type": "STRING",
            "nullable": True,
        },
        "detected_condition": {
            "type": "STRING",
            "enum": ["Clean", "Slightly Soiled", "Crushed / Mixed", "Heavily Contaminated", "Unknown"],
        },
        "visual_evidence": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
        "explanation": {
            "type": "STRING",
        },
    },
    "required": [
        "plastic_type",
        "confidence_level",
        "resin_code",
        "detected_condition",
        "visual_evidence",
        "explanation",
    ],
}


class GeminiNotConfiguredError(RuntimeError):
    """Raised when GEMINI_API_KEY / GOOGLE_API_KEY is missing."""


class GeminiAnalysisError(RuntimeError):
    """Raised when the Gemini multimodal API call fails or returns invalid output."""


def get_active_model_key() -> str:
    return f"gemini:{GEMINI_MODEL}:v4"


def _normalize_confidence_level(raw_value: Any) -> str:
    val = str(raw_value or "").strip().capitalize()
    if val in CONFIDENCE_LEVELS:
        return val
    return "Uncertain"


def _normalize_condition(raw_value: Any) -> Optional[str]:
    val = str(raw_value or "").strip()
    if val in QUALITY_MULTIPLIERS:
        return val
    return None


async def _discover_fallback_model(failed_model: str) -> Optional[str]:
    """Discover an active image-capable Gemini Flash/Pro model if the configured model returns 404."""
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                "https://generativelanguage.googleapis.com/v1beta/models",
                headers={"x-goog-api-key": GEMINI_API_KEY},
            )
        if resp.status_code >= 400:
            return None
        models = resp.json().get("models", [])
    except Exception:
        return None

    candidates: List[str] = []
    for m in models:
        methods = m.get("supportedGenerationMethods") or []
        if "generateContent" not in methods:
            continue
        short = str(m.get("name", "")).removeprefix("models/")
        if not short.startswith("gemini-") or short == failed_model:
            continue
        if re.search(r"embedding|imagen|veo|tts|audio|live|aqa|image-generation", short, re.I):
            continue
        if re.search(r"flash|pro", short, re.I):
            candidates.append(short)

    if not candidates:
        return None

    def _score(model_id: str) -> tuple:
        s = 0
        if re.search(r"flash", model_id, re.I):
            s += 20
        if not re.search(r"preview|exp", model_id, re.I):
            s += 10
        if re.search(r"lite", model_id, re.I):
            s -= 2
        return (s, model_id)

    candidates.sort(key=_score, reverse=True)
    return candidates[0]


async def _analyze_with_gemini(image_bytes: bytes, content_type: str) -> Dict[str, Any]:
    if not GEMINI_API_KEY:
        raise GeminiNotConfiguredError(
            "GEMINI_API_KEY is not configured on the backend server. "
            "Add your Gemini API key in backend/.env (or your host environment variables) "
            "to enable automatic multimodal plastic identification."
        )

    encoded = base64.b64encode(image_bytes).decode("ascii")
    mime = content_type if content_type.startswith("image/") else "image/jpeg"

    active_model = GEMINI_MODEL
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": ANALYSIS_PROMPT},
                    {"inline_data": {"mime_type": mime, "data": encoded}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.0,
            "topK": 1,
            "responseMimeType": "application/json",
            "responseSchema": GEMINI_RESPONSE_SCHEMA,
        },
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{active_model}:generateContent"
            resp = await client.post(
                url,
                headers={"x-goog-api-key": GEMINI_API_KEY},
                json=payload,
            )
            if resp.status_code == 404:
                discovered = await _discover_fallback_model(active_model)
                if discovered:
                    active_model = discovered
                    url = f"https://generativelanguage.googleapis.com/v1beta/models/{active_model}:generateContent"
                    resp = await client.post(
                        url,
                        headers={"x-goog-api-key": GEMINI_API_KEY},
                        json=payload,
                    )
    except httpx.TimeoutException as exc:
        raise GeminiAnalysisError(
            "Gemini API request timed out. Please try again."
        ) from exc
    except httpx.RequestError as exc:
        raise GeminiAnalysisError(
            f"Could not reach the Gemini API service: {exc}"
        ) from exc

    if resp.status_code >= 400:
        detail = ""
        try:
            err_json = resp.json()
            detail = err_json.get("error", {}).get("message", "")
        except Exception:
            detail = ""
        detail_suffix = f": {detail}" if detail else ""
        raise GeminiAnalysisError(
            f"Gemini API error ({resp.status_code}) using model '{active_model}'{detail_suffix}"
        )

    try:
        data = resp.json()
        text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
    except (ValueError, IndexError, KeyError, TypeError) as exc:
        raise GeminiAnalysisError("Gemini API returned an unexpected response structure.") from exc

    parsed = _extract_json_block(text)
    if not parsed:
        raise GeminiAnalysisError("Gemini API did not return valid JSON classification output.")

    raw_type = str(parsed.get("plastic_type", UNCERTAIN_TYPE)).upper().strip()
    confidence_level = _normalize_confidence_level(parsed.get("confidence_level"))

    raw_resin = parsed.get("resin_code")
    resin_code = str(raw_resin).strip() if raw_resin and str(raw_resin).strip().lower() not in {"null", "none", "n/a"} else None

    # Guardrail: never allow High confidence without a readable resin code / marking
    if confidence_level == "High" and not resin_code:
        confidence_level = "Medium"

    # Guardrail: invalid polymer or Uncertain confidence -> UNCERTAIN
    if raw_type not in PLASTIC_MARKET_RATES or raw_type == UNCERTAIN_TYPE or confidence_level == "Uncertain":
        p_type = UNCERTAIN_TYPE
        confidence_level = "Uncertain"
        resin_code = None
    else:
        p_type = raw_type

    is_uncertain = p_type == UNCERTAIN_TYPE or confidence_level == "Uncertain"
    is_rate_supported = (not is_uncertain) and (confidence_level in SUPPORTED_RATE_CONFIDENCE_LEVELS)

    detected_condition = _normalize_condition(parsed.get("detected_condition") or parsed.get("quality_grade"))

    raw_evidence = parsed.get("visual_evidence") or parsed.get("detected_items") or []
    evidence = [str(item).strip() for item in raw_evidence if str(item).strip()][:4]

    explanation = str(parsed.get("explanation") or parsed.get("summary") or "").strip()
    if not is_rate_supported:
        tip = "Please upload a clearer, well-lit close-up of the recycling symbol or material marking."
        if is_uncertain and not explanation:
            explanation = f"Plastic type uncertain. {tip}"
        elif is_uncertain and "uncertain" not in explanation.lower():
            explanation = f"Plastic type uncertain. {explanation} {tip}"
        elif not is_uncertain and tip.lower() not in explanation.lower():
            explanation = f"{explanation} {tip}".strip()

    return {
        "plastic_type": p_type,
        "confidence_level": confidence_level,
        "is_uncertain": is_uncertain,
        "is_rate_supported": is_rate_supported,
        "quality_grade": detected_condition,
        "detected_condition": detected_condition,
        "resin_code": resin_code,
        "visual_evidence": evidence,
        "detected_items": evidence,
        "explanation": explanation,
        "summary": explanation,
        "ai_source": "gemini-api",
        "ai_source_label": f"Google Gemini API ({active_model})",
        "model_key": f"gemini:{active_model}:v4",
        "is_demo_fallback": False,
        "is_simulated": False,
    }


async def analyze_plastic_image(
    image_bytes: bytes,
    content_type: str,
    weight_kg: Optional[float] = None,
) -> Dict[str, Any]:
    result = await _analyze_with_gemini(image_bytes, content_type)

    if not result.get("is_rate_supported"):
        return {
            **result,
            "value_estimate": None,
            "circular_recommendations": None,
        }

    estimate = calculate_value_estimate(
        plastic_type=result["plastic_type"],
        quality_grade=result.get("detected_condition"),
        weight_kg=weight_kg,
    )
    recommendations = get_circular_recommendations(
        plastic_type=result["plastic_type"],
        quality_grade=result.get("detected_condition") or "Clean",
    )
    return {
        **result,
        "value_estimate": estimate,
        "circular_recommendations": recommendations,
    }
