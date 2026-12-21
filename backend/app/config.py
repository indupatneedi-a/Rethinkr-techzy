import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

UPLOADS_DIR = BASE_DIR / "uploads"
QR_CODES_DIR = BASE_DIR / "qr_codes"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
QR_CODES_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_PATH = os.getenv("DATABASE_PATH", str(BASE_DIR / "rethinkr.db"))
if not os.path.isabs(DATABASE_PATH):
    DATABASE_PATH = str(BASE_DIR / DATABASE_PATH)

GEMINI_API_KEY = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()

WATSONX_API_KEY = os.getenv("WATSONX_API_KEY", "").strip()
WATSONX_PROJECT_ID = os.getenv("WATSONX_PROJECT_ID", "").strip()
WATSONX_URL = os.getenv("WATSONX_URL", "https://us-south.ml.cloud.ibm.com").strip()

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip()
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/")

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
    ).split(",")
    if origin.strip()
]

# Indicative Indian market rates (INR per kg) for plastic recyclables
PLASTIC_MARKET_RATES = {
    "PET": {"min": 18.0, "max": 32.0, "co2_per_kg": 1.8, "label": "PET (#1) — Polyethylene Terephthalate"},
    "HDPE": {"min": 24.0, "max": 42.0, "co2_per_kg": 1.5, "label": "HDPE (#2) — High-Density Polyethylene"},
    "PP": {"min": 16.0, "max": 30.0, "co2_per_kg": 1.4, "label": "PP (#5) — Polypropylene"},
    "LDPE": {"min": 12.0, "max": 22.0, "co2_per_kg": 1.6, "label": "LDPE (#4) — Low-Density Polyethylene"},
    "PVC": {"min": 10.0, "max": 20.0, "co2_per_kg": 1.2, "label": "PVC (#3) — Polyvinyl Chloride"},
    "PS": {"min": 8.0, "max": 16.0, "co2_per_kg": 1.1, "label": "PS (#6) — Polystyrene"},
    "OTHER": {"min": 6.0, "max": 14.0, "co2_per_kg": 0.9, "label": "Other / Mixed Plastic (#7)"},
}

QUALITY_MULTIPLIERS = {
    "Clean": 1.0,
    "Slightly Soiled": 0.85,
    "Crushed / Mixed": 0.72,
    "Heavily Contaminated": 0.45,
}
