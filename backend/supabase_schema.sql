-- RETHINKR Supabase (PostgreSQL) Schema
-- Matches the local SQLite schema in app/database.py for seamless migration.
-- Run this in your Supabase SQL Editor when moving to hosted production.

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    role TEXT NOT NULL CHECK (role IN ('household', 'shop', 'collector', 'recycler', 'buyer', 'shg', 'municipality')),
    location TEXT NOT NULL,
    organization TEXT,
    accepted_materials TEXT, -- comma-separated list for buyers/recyclers (e.g., 'PET,HDPE,PP')
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listings (
    id BIGSERIAL PRIMARY KEY,
    batch_code TEXT UNIQUE NOT NULL,
    seller_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    plastic_type TEXT NOT NULL CHECK (plastic_type IN ('PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER')),
    quality_grade TEXT NOT NULL CHECK (quality_grade IN ('Clean', 'Slightly Soiled', 'Crushed / Mixed', 'Heavily Contaminated')),
    weight_kg NUMERIC(10, 2) NOT NULL CHECK (weight_kg > 0),
    estimated_min_value NUMERIC(10, 2) NOT NULL,
    estimated_max_value NUMERIC(10, 2) NOT NULL,
    estimated_rate_per_kg NUMERIC(10, 2) NOT NULL,
    ai_confidence NUMERIC(5, 2) NOT NULL DEFAULT 0,
    ai_source TEXT NOT NULL DEFAULT 'local-heuristic',
    ai_summary TEXT,
    circular_recommendations_json TEXT,
    location TEXT NOT NULL,
    image_path TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'Listed' CHECK (status IN ('Listed', 'Offer Accepted', 'Collector Assigned', 'Picked Up', 'Delivered to Recycler', 'Recycled & Verified')),
    accepted_offer_id BIGINT,
    assigned_collector_id BIGINT REFERENCES users(id),
    pickup_mode TEXT DEFAULT 'Collector Pickup',
    pickup_notes TEXT,
    final_payout NUMERIC(10, 2),
    recycler_confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS offers (
    id BIGSERIAL PRIMARY KEY,
    listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    buyer_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rate_per_kg NUMERIC(10, 2) NOT NULL CHECK (rate_per_kg > 0),
    total_amount NUMERIC(10, 2) NOT NULL,
    pickup_preference TEXT NOT NULL DEFAULT 'Collector Pickup',
    message TEXT,
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracking_events (
    id BIGSERIAL PRIMARY KEY,
    listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    batch_code TEXT NOT NULL,
    stage TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    location TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_plastic_type ON listings(plastic_type);
CREATE INDEX IF NOT EXISTS idx_offers_listing_id ON offers(listing_id);
CREATE INDEX IF NOT EXISTS idx_tracking_batch_code ON tracking_events(batch_code);
