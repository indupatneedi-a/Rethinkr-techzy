# RETHINKR — Transforming Plastic Waste into an Identifiable, Valuable & Reusable Resource

Built for **Innovision AP 2026** by **Team TechZy**  
*B.Tech CSE (AI & ML), 1st Year — Pydah College of Engineering*  
Theme: **Smart Governance, Cities & Infrastructure** | Problem Area: **Waste Management and Recycling**

---

## Features Implemented

Every core capability from the RETHINKR presentation is implemented and working end-to-end:

1. **AI Plastic Scanner (`POST /api/ai/scan`)**
   - Upload or capture a plastic photo directly from mobile or desktop.
   - Browser-side canvas compression shrinks large photos before upload for poor-internet regions.
   - Uses **Google Gemini Vision API** when `GEMINI_API_KEY` is configured.
   - Automatically falls back to **local Python Pillow image analysis** when no API key is set (transparently labeled as Demo Mode so the prototype works completely offline/locally).
2. **Plastic Quality & Value Estimator (`POST /api/estimate`)**
   - Assesses visible condition (`Clean`, `Slightly Soiled`, `Crushed / Mixed`, `Heavily Contaminated`) + manual weight entry (kg).
   - Computes indicative Indian market rates and total ₹ value range per resin (`PET`, `HDPE`, `PP`, `LDPE`, `PVC`, `PS`, `OTHER`).
3. **Circular Product Recommendations**
   - Suggests recycling, reuse, and upcycling options based on plastic category and quality grade.
   - Modular engine structured for **IBM watsonx.ai** integration (`WATSONX_API_KEY` + `WATSONX_PROJECT_ID`).
4. **Smart Buyer Marketplace (`/marketplace`)**
   - Filter by plastic type, status, and keyword search.
   - Highlights **Smart Buyer Matching** scores based on accepted materials and buyer role.
   - Buyers submit ₹/kg offers with pickup preferences; sellers compare and accept offers.
5. **Smart Collection & Logistics (`/logistics`)**
   - Assign registered waste collectors and advance batches through:  
     `Offer Accepted` → `Collector Assigned` → `Picked Up` → `Delivered to Recycler` → `Recycled & Verified`.
6. **QR-based Plastic Impact Passport (`/passport/:batchCode`)**
   - Python `qrcode` library generates a unique printable PNG QR code for every batch.
   - Full traceability timeline with actors, timestamps, locations, payout, and CO₂ impact.
7. **Impact Dashboard (`/dashboard`)**
   - Strictly counts **processed/recycled kg, earnings (₹), and CO₂ avoided ONLY after recycler confirmation** (`Recycled & Verified`), keeping unconfirmed batches separate as Active Pipeline.
8. **Poor Internet / Offline-First Support**
   - Image auto-compression before upload (`frontend/src/utils/imageCompress.js`).
   - **Save Draft Offline** stores listings in `localStorage` and syncs once back online.
   - PWA manifest + service worker shell (`frontend/public/manifest.json`, `sw.js`).

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── main.py         # FastAPI endpoints & CORS
│   │   ├── config.py       # Env vars & market rate config
│   │   ├── database.py     # SQLite schema + realistic AP seed data
│   │   ├── ai_service.py   # Gemini API + local Pillow fallback + circular recs
│   │   └── qr_service.py   # Python qrcode generator
│   ├── supabase_schema.sql # Production PostgreSQL schema for Supabase
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/             # PWA manifest, service worker, SVG icon
│   └── src/
│       ├── pages/          # Home, Scanner, Marketplace, Logistics, Passport, Dashboard, Profile
│       ├── components/     # Navbar, QrModal, StatusBadge
│       └── utils/          # imageCompress.js, offlineQueue.js
├── netlify.toml            # Planned Netlify frontend config
├── render.yaml             # Planned Render backend config
└── start_rethinkr.ps1      # One-click Windows launcher
```

---

## Quick Start (Local)

### Option 1: One-click Windows script
```powershell
.\start_rethinkr.ps1
```

### Option 2: Run manually in two terminals

**Terminal 1 — FastAPI Backend** (`http://127.0.0.1:8000`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
API docs are automatically available at `http://127.0.0.1:8000/docs`.

**Terminal 2 — React Frontend** (`http://localhost:5173`)
```powershell
cd frontend
npm run dev
```

---

## Connecting Live API Keys (Optional)

Copy `backend/.env.example` to `backend/.env` and fill in any of the following:
- `GEMINI_API_KEY` — enables live Google Gemini Vision classification for plastic photos.
- `WATSONX_API_KEY` & `WATSONX_PROJECT_ID` — enables live IBM watsonx.ai status hook for circular product recommendations.
- `SUPABASE_URL` & `SUPABASE_ANON_KEY` — run `backend/supabase_schema.sql` in your Supabase SQL Editor when moving from local SQLite to hosted PostgreSQL.

---

## Suggested Judge Demo Flow (Innovision AP 2026)

1. **Home** — Show the live *Verified Impact Snapshot* (only recycler-confirmed batches count).
2. **AI Scanner** — Upload a plastic bottle photo → point out mobile image compression, AI category & quality detection, ₹ estimate, circular product ideas, and Smart Buyer Matching → click **List on Marketplace & Generate QR**.
3. **QR Plastic Impact Passport** — Show the unique QR code and timeline (also inspect sample batch `RTK-2026-1001` or `RTK-2026-1003`).
4. **Marketplace** — Switch active demo role in the top bar (e.g., to *Godavari Polymer Recyclers*), submit an offer, then switch back to the seller and accept it.
5. **Logistics** — Assign *Ramesh Eco Collector*, mark **Picked Up** → **Delivered to Recycler** → switch to *Godavari Polymer Recyclers* and click **Confirm Recycled**.
6. **Impact Dashboard** — Watch the Verified Recycled kg, Earnings (₹), and CO₂ saved increase immediately after recycler confirmation!
