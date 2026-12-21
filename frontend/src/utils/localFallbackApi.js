import QRCode from 'qrcode';
import { computeFileHash } from './imageHash.js';

const STORE_KEY = 'rethinkr_local_store_v1';
const SCAN_CACHE_KEY = 'rethinkr_scan_cache_v2';
const BROWSER_MODEL_KEY = 'browser-canvas-demo:deterministic-v2';
const UNCERTAIN_TYPE = 'UNCERTAIN';

// Shared deterministic keyword rules (aligned with backend/app/ai_service.py)
const KEYWORD_RULES = [
  ['PET', /\b(pet|water bottle|beverage bottle|soda bottle|soft drink bottle|mineral water|clear bottle|rpet)\b/i, ['Keyword cue matching PET beverage packaging']],
  ['HDPE', /\b(hdpe|detergent jug|detergent bottle|milk jug|milk can|jerrycan|jerry can|bleach bottle|shampoo bottle|hdpe drum)\b/i, ['Keyword cue matching rigid HDPE container']],
  ['PP', /\b(pp|polypropylene|yogurt tub|food tub|pp container|plastic chair|woven sack|ice cream tub)\b/i, ['Keyword cue matching molded PP item']],
  ['LDPE', /\b(ldpe|shrink wrap|cling wrap|mulch film|bubble wrap|plastic film|carry bag|polythene bag)\b/i, ['Keyword cue matching flexible LDPE film']],
  ['PVC', /\b(pvc|pvc pipe|conduit pipe|upvc|cpvc|drainage pipe)\b/i, ['Keyword cue matching rigid PVC piping']],
  ['PS', /\b(ps|polystyrene|thermocol|styrofoam|eps foam)\b/i, ['Keyword cue matching polystyrene foam']],
];

let memoryScanCache = null;

function readScanCache() {
  if (memoryScanCache) return memoryScanCache;
  try {
    const raw = localStorage.getItem(SCAN_CACHE_KEY);
    memoryScanCache = raw ? JSON.parse(raw) : {};
    if (!memoryScanCache || typeof memoryScanCache !== 'object') memoryScanCache = {};
  } catch {
    memoryScanCache = {};
  }
  return memoryScanCache;
}

function writeScanCache(cache) {
  memoryScanCache = cache;
  try {
    // Keep cache compact (max 40 entries)
    const keys = Object.keys(cache);
    if (keys.length > 40) {
      keys.slice(0, keys.length - 40).forEach((k) => delete cache[k]);
    }
    localStorage.setItem(SCAN_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Fallback to in-memory cache if storage quota is full
  }
}

export const PLASTIC_MARKET_RATES = {
  PET: { min: 18, max: 32, co2_per_kg: 1.8, label: 'PET (#1) — Polyethylene Terephthalate' },
  HDPE: { min: 24, max: 42, co2_per_kg: 1.5, label: 'HDPE (#2) — High-Density Polyethylene' },
  PP: { min: 16, max: 30, co2_per_kg: 1.4, label: 'PP (#5) — Polypropylene' },
  LDPE: { min: 12, max: 22, co2_per_kg: 1.6, label: 'LDPE (#4) — Low-Density Polyethylene' },
  PVC: { min: 10, max: 20, co2_per_kg: 1.2, label: 'PVC (#3) — Polyvinyl Chloride' },
  PS: { min: 8, max: 16, co2_per_kg: 1.1, label: 'PS (#6) — Polystyrene' },
  OTHER: { min: 6, max: 14, co2_per_kg: 0.9, label: 'Other / Mixed Plastic (#7)' },
};

export const QUALITY_MULTIPLIERS = {
  Clean: 1.0,
  'Slightly Soiled': 0.85,
  'Crushed / Mixed': 0.72,
  'Heavily Contaminated': 0.45,
};

const CIRCULAR_CATALOG = {
  PET: {
    recycling: [
      { title: 'Food-Grade rPET Flakes & Bottles', detail: 'Hot-washed and pelletized into recycled bottles and clear packaging.' },
      { title: 'Polyester Staple Fiber (PSF)', detail: 'Spun into textiles, backpacks, curtains, and carpet yarns.' },
    ],
    reuse: [
      { title: 'Drip Irrigation & Seedling Planters', detail: 'Ideal for rural kitchens, gardens, and small nursery farms.' },
      { title: 'Refillable Utility Storage', detail: 'Clean, dry jars for grains, nails, or workshop supplies.' },
    ],
    upcycling: [
      { title: 'Eco-Bricks for Community Seating', detail: 'Compacted plastic-filled bottles for village park benches or walls.' },
      { title: '3D Printing rPET Filament', detail: 'Pultruded strips turned into filament for college maker labs.' },
    ],
  },
  HDPE: {
    recycling: [
      { title: 'Agricultural Pipes & Conduits', detail: 'Durable, weather-resistant piping for irrigation and drainage.' },
      { title: 'Industrial Crates & Drums', detail: 'Reprocessed into strong reusable transport crates and buckets.' },
    ],
    reuse: [
      { title: 'Water & Oil Storage Jerrycans', detail: 'Heavy-duty containers reused for non-potable agricultural liquids.' },
      { title: 'Workshop Parts Organizers', detail: 'Cut and labeled bins for hardware shops and mechanics.' },
    ],
    upcycling: [
      { title: 'Recycled Lumber & School Benches', detail: 'Pressed into rot-proof planks for outdoor benches and fencing.' },
      { title: 'Colorful Sheet Art & Coasters', detail: 'Heat-pressed bottle caps become durable tabletops and tiles.' },
    ],
  },
  PP: {
    recycling: [
      { title: 'Automotive & Two-Wheeler Parts', detail: 'Battery casings, mudguards, and interior trims.' },
      { title: 'Molded Chairs & Household Bins', detail: 'Injection-molded furniture, dustbins, and storage boxes.' },
    ],
    reuse: [
      { title: 'Stackable Tiffin & Pantry Boxes', detail: 'Intact food-grade tubs reused for dry goods storage.' },
      { title: 'Seed & Grain Sorting Trays', detail: 'Lightweight containers for SHGs and small farms.' },
    ],
    upcycling: [
      { title: 'Woven Utility Mats & Totes', detail: 'PP woven sacks stitched into durable market bags.' },
      { title: 'Broom Bristles & Brushes', detail: 'Shredded PP extruded into sturdy cleaning brush fibers.' },
    ],
  },
  LDPE: {
    recycling: [
      { title: 'Agricultural Mulch Films', detail: 'Clean LDPE films recycled into weed-control sheets for crops.' },
      { title: 'Garbage Liners & Carry Bags', detail: 'Re-extruded into thick recycled municipal waste bags.' },
    ],
    reuse: [
      { title: 'Parcel Cushioning & Protective Wraps', detail: 'Clean packaging film reused for local e-commerce shipping.' },
      { title: 'Weatherproof Tool Covers', detail: 'Temporary rain protection for small shop inventory.' },
    ],
    upcycling: [
      { title: 'Plastic-Modified Road Bitumen', detail: 'Shredded dry film blended into asphalt for durable rural roads.' },
      { title: 'Paver Blocks & Roofing Tiles', detail: 'Mixed with sand and compressed into heavy-duty interlock tiles.' },
    ],
  },
  PVC: {
    recycling: [
      { title: 'Drainage & Conduit Piping', detail: 'Strictly segregated PVC reprocessed into non-potable pipes.' },
      { title: 'Cable Insulation & Flooring', detail: 'Recycled into industrial floor mats and electrical sheathing.' },
    ],
    reuse: [
      { title: 'Modular Greenhouse Frames', detail: 'Undamaged pipe sections reused for small shade nets.' },
      { title: 'Cable & Hose Reels', detail: 'Offcuts repurposed as sturdy workshop cable organizers.' },
    ],
    upcycling: [
      { title: 'Raised Garden Beds', detail: 'Intact conduits arranged into lightweight edging for herbs.' },
      { title: 'Tool & Umbrella Stands', detail: 'Bundled pipe lengths painted for clean indoor storage.' },
    ],
  },
  PS: {
    recycling: [
      { title: 'Densified Insulation Boards', detail: 'Compacted foam recycled into thermal insulation panels.' },
      { title: 'Picture Frames & Molding', detail: 'Re-pelletized into rigid stationery trays and trim strips.' },
    ],
    reuse: [
      { title: 'Fragile Shipping Protectors', detail: 'Intact molded foam reused by electronics and ceramics shops.' },
      { title: 'Seedling Starter Trays', detail: 'Lightweight insulated trays for small plant nurseries.' },
    ],
    upcycling: [
      { title: 'Lightweight Concrete Aggregate', detail: 'Shredded foam blended for non-structural insulation blocks.' },
      { title: 'Acoustic Wall Panels', detail: 'Encased recycled PS used in DIY sound dampening.' },
    ],
  },
  OTHER: {
    recycling: [
      { title: 'RDF (Refuse-Derived Fuel) Co-Processing', detail: 'Routed to authorized cement kilns when mechanical recycling is not viable.' },
      { title: 'Composite Board Milling', detail: 'Mixed rigid plastics pressed into low-grade utility sheets.' },
    ],
    reuse: [
      { title: 'Dry Sorting Before Disposal', detail: 'Hand-separating caps, labels, and foil boosts recovery value.' },
      { title: 'Local Drop-Off Aggregation', detail: 'Consolidate at SHG centers so specialized recyclers can pick up.' },
    ],
    upcycling: [
      { title: 'Paver Bricks (Mixed Plastic + Sand)', detail: 'Community-scale thermal molding into footpath blocks.' },
      { title: 'Eco-Brick Fill Material', detail: 'Clean, dry wrappers stuffed tightly inside PET bottles.' },
    ],
  },
};

function round2(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

function nowIso() {
  return new Date().toISOString();
}

function daysAgoIso(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

function getOrigin() {
  return typeof window !== 'undefined' ? window.location.origin : 'https://rethinkr-techzy.netlify.app';
}

export function calculateValueEstimate(plasticType, qualityGrade, weightKg = null) {
  const upper = String(plasticType || 'OTHER').toUpperCase();
  const code = PLASTIC_MARKET_RATES[upper] ? upper : 'OTHER';
  const quality = QUALITY_MULTIPLIERS[qualityGrade] !== undefined ? qualityGrade : 'Slightly Soiled';
  const rateInfo = PLASTIC_MARKET_RATES[code];
  const mult = QUALITY_MULTIPLIERS[quality];

  const minRate = round2(rateInfo.min * mult);
  const maxRate = round2(rateInfo.max * mult);
  const avgRate = round2((minRate + maxRate) / 2);
  const numericWeight = Number(weightKg);
  const hasWeight = weightKg !== null && weightKg !== '' && Number.isFinite(numericWeight) && numericWeight > 0;
  const safeWeight = hasWeight ? round2(numericWeight) : null;

  return {
    plastic_type: code,
    plastic_label: rateInfo.label,
    quality_grade: quality,
    weight_kg: safeWeight,
    rate_min_per_kg: minRate,
    rate_max_per_kg: maxRate,
    estimated_rate_per_kg: avgRate,
    estimated_min_value: safeWeight !== null ? round2(minRate * safeWeight) : null,
    estimated_max_value: safeWeight !== null ? round2(maxRate * safeWeight) : null,
    co2_potential_kg: safeWeight !== null ? round2(rateInfo.co2_per_kg * safeWeight) : null,
    currency: 'INR',
  };
}

export function getCircularRecommendations(plasticType, qualityGrade = 'Clean') {
  const upper = String(plasticType || 'OTHER').toUpperCase();
  const code = CIRCULAR_CATALOG[upper] ? upper : 'OTHER';
  const base = CIRCULAR_CATALOG[code];

  let advisory = 'Keep batches dry, label-free, and segregated by resin type to unlock top recycler rates.';
  if (qualityGrade === 'Heavily Contaminated') {
    advisory = 'Rinse and sun-dry this batch first, or route via co-processing / paver upcycling since soiled plastic lowers recycling yield.';
  } else if (qualityGrade === 'Crushed / Mixed') {
    advisory = 'Separate caps (usually HDPE/PP) from bottle bodies (usually PET) to earn 15–25% higher offers.';
  }

  return {
    plastic_type: code,
    quality_grade: qualityGrade,
    source: 'local-browser-engine',
    source_label: 'RETHINKR Circular Engine (Browser Demo • watsonx.ai-ready)',
    advisory,
    recycling: base.recycling,
    reuse: base.reuse,
    upcycling: base.upcycling,
  };
}

function createInitialStore() {
  const users = [
    { id: 1, name: 'Indu Seetala Patneedi', email: 'indu@rethinkr.local', phone: '+91 6281433584', role: 'household', location: 'Patavala Village, Kakinada', organization: 'Team TechZy Household', accepted_materials: '', created_at: daysAgoIso(15) },
    { id: 2, name: 'Lakshmi Kirana Store', email: 'lakshmi.shop@rethinkr.local', phone: '+91 9848011223', role: 'shop', location: 'Pydah College Road, Kakinada', organization: 'Lakshmi General & Kirana', accepted_materials: '', created_at: daysAgoIso(14) },
    { id: 3, name: 'Surya Women SHG', email: 'surya.shg@rethinkr.local', phone: '+91 9866223344', role: 'shg', location: 'Rajahmundry Rural', organization: 'Surya Eco Self-Help Group', accepted_materials: '', created_at: daysAgoIso(12) },
    { id: 4, name: 'Ramesh Eco Collector', email: 'ramesh.collector@rethinkr.local', phone: '+91 9440112255', role: 'collector', location: 'Kakinada & Samalkota', organization: 'GreenRoute Collection', accepted_materials: 'PET,HDPE,PP,LDPE', created_at: daysAgoIso(11) },
    { id: 5, name: 'Godavari Polymer Recyclers', email: 'ops@godavarirecyclers.local', phone: '+91 9701223366', role: 'recycler', location: 'Visakhapatnam Industrial Estate', organization: 'Godavari Polymer Recyclers Pvt Ltd', accepted_materials: 'PET,HDPE,PP', created_at: daysAgoIso(10) },
    { id: 6, name: 'Coastal Upcycle Traders', email: 'buy@coastalupcycle.local', phone: '+91 9177445588', role: 'buyer', location: 'Kakinada Port Area', organization: 'Coastal Upcycle Hub', accepted_materials: 'PET,LDPE,PP,OTHER', created_at: daysAgoIso(9) },
    { id: 7, name: 'Kakinada Eco Cell', email: 'ecocell@kmc.local', phone: '+91 8842350011', role: 'municipality', location: 'Kakinada Municipal Limits', organization: 'Smart Governance Eco Desk', accepted_materials: 'PET,HDPE,PP,LDPE,PVC,PS,OTHER', created_at: daysAgoIso(8) },
  ];

  const makeSeedListing = (opts) => {
    const est = calculateValueEstimate(opts.plastic_type, opts.quality_grade, opts.weight_kg);
    const recs = getCircularRecommendations(opts.plastic_type, opts.quality_grade);
    const created_at = daysAgoIso(opts.created_days_ago);
    const confirmed_at = opts.confirmed_days_ago != null ? daysAgoIso(opts.confirmed_days_ago) : null;
    return {
      id: opts.id,
      batch_code: opts.batch_code,
      seller_id: opts.seller_id,
      title: opts.title,
      plastic_type: opts.plastic_type,
      quality_grade: opts.quality_grade,
      weight_kg: opts.weight_kg,
      estimated_min_value: est.estimated_min_value,
      estimated_max_value: est.estimated_max_value,
      estimated_rate_per_kg: est.estimated_rate_per_kg,
      ai_confidence: opts.confidence,
      ai_source: 'seed-demo',
      ai_summary: opts.ai_summary,
      circular_recommendations_json: JSON.stringify(recs),
      location: opts.location,
      image_path: '',
      notes: opts.notes,
      status: opts.status,
      accepted_offer_id: opts.accepted_offer_id || null,
      assigned_collector_id: opts.assigned_collector_id || null,
      pickup_mode: opts.pickup_mode || 'Collector Pickup',
      pickup_notes: opts.pickup_notes || '',
      final_payout: opts.final_payout ?? null,
      recycler_confirmed_at: confirmed_at,
      created_at,
      updated_at: confirmed_at || daysAgoIso(Math.max(0.2, opts.created_days_ago - 0.5)),
    };
  };

  const listings = [
    makeSeedListing({
      id: 1, batch_code: 'RTK-2026-1001', seller_id: 1,
      title: 'Clean Drinking Water PET Bottles', plastic_type: 'PET', quality_grade: 'Clean', weight_kg: 18.5, confidence: 92.0,
      ai_summary: 'Sorted clear PET bottles rinsed and crushed to reduce volume.',
      location: 'Patavala Village, Kakinada', notes: 'Collected near village bus-stop clean-up drive.',
      status: 'Recycled & Verified', accepted_offer_id: 1, assigned_collector_id: 4,
      pickup_mode: 'Collector Pickup', pickup_notes: 'Morning pickup completed near village road.',
      final_payout: 536.5, created_days_ago: 10, confirmed_days_ago: 3,
    }),
    makeSeedListing({
      id: 2, batch_code: 'RTK-2026-1002', seller_id: 3,
      title: 'Detergent & Milk HDPE Containers', plastic_type: 'HDPE', quality_grade: 'Clean', weight_kg: 32.0, confidence: 89.5,
      ai_summary: 'Rigid colored HDPE jugs, caps sorted separately.',
      location: 'Rajahmundry Rural', notes: 'Bundled by 12 SHG member households.',
      status: 'Recycled & Verified', accepted_offer_id: 2, assigned_collector_id: 4,
      pickup_mode: 'Collector Pickup', pickup_notes: 'Weighed digitally at SHG collection shed.',
      final_payout: 1216.0, created_days_ago: 8, confirmed_days_ago: 1.5,
    }),
    makeSeedListing({
      id: 3, batch_code: 'RTK-2026-1003', seller_id: 2,
      title: 'Retail PP Beverage & Food Tubs', plastic_type: 'PP', quality_grade: 'Slightly Soiled', weight_kg: 24.0, confidence: 84.0,
      ai_summary: 'Rigid polypropylene crates and food containers from store deliveries.',
      location: 'Pydah College Road, Kakinada', notes: 'Stacked behind shop shutter for easy loading.',
      status: 'Picked Up', accepted_offer_id: 3, assigned_collector_id: 4,
      pickup_mode: 'Collector Pickup', pickup_notes: 'Picked up by Ramesh Eco Collector en route to Visakhapatnam.',
      final_payout: null, created_days_ago: 4,
    }),
    makeSeedListing({
      id: 4, batch_code: 'RTK-2026-1004', seller_id: 1,
      title: 'Clear PET Bottles from College Canteen', plastic_type: 'PET', quality_grade: 'Clean', weight_kg: 14.0, confidence: 90.0,
      ai_summary: 'Collected after campus event; mostly transparent 500ml and 1L PET bottles.',
      location: 'Pydah College Area, Kakinada', notes: 'Available for pickup after 4 PM.',
      status: 'Listed', pickup_mode: 'Collector Pickup', created_days_ago: 2,
    }),
    makeSeedListing({
      id: 5, batch_code: 'RTK-2026-1005', seller_id: 2,
      title: 'Clean LDPE Packaging Shrink Wrap', plastic_type: 'LDPE', quality_grade: 'Clean', weight_kg: 20.0, confidence: 79.0,
      ai_summary: 'Dry transparent shrink-wrap film stripped from carton pallets.',
      location: 'Pydah College Road, Kakinada', notes: 'Kept dry indoors inside two woven sacks.',
      status: 'Listed', pickup_mode: 'Seller Drop-off', created_days_ago: 1.5,
    }),
    makeSeedListing({
      id: 6, batch_code: 'RTK-2026-1006', seller_id: 3,
      title: 'Sorted Colorful HDPE Bottle Caps', plastic_type: 'HDPE', quality_grade: 'Crushed / Mixed', weight_kg: 11.5, confidence: 81.5,
      ai_summary: 'Pre-sorted rigid bottle caps ready for upcycled sheet pressing.',
      location: 'Rajahmundry Rural', notes: 'Zero metal rings mixed in.',
      status: 'Listed', pickup_mode: 'Collector Pickup', created_days_ago: 0.8,
    }),
  ];

  const offers = [
    { id: 1, listing_id: 1, buyer_id: 5, rate_per_kg: 29.0, total_amount: 536.5, pickup_preference: 'Collector Pickup', message: 'Clean baled PET qualifies for our rPET flake line.', status: 'Accepted', created_at: daysAgoIso(9) },
    { id: 2, listing_id: 2, buyer_id: 5, rate_per_kg: 38.0, total_amount: 1216.0, pickup_preference: 'Collector Pickup', message: 'Excellent HDPE grade for pipe extrusion.', status: 'Accepted', created_at: daysAgoIso(7) },
    { id: 3, listing_id: 3, buyer_id: 5, rate_per_kg: 23.0, total_amount: 552.0, pickup_preference: 'Collector Pickup', message: 'Ready to process once delivered and weighed.', status: 'Accepted', created_at: daysAgoIso(3.5) },
    { id: 4, listing_id: 4, buyer_id: 5, rate_per_kg: 28.0, total_amount: 392.0, pickup_preference: 'Collector Pickup', message: 'We can route our Kakinada van tomorrow morning.', status: 'Pending', created_at: daysAgoIso(1.2) },
    { id: 5, listing_id: 4, buyer_id: 6, rate_per_kg: 26.5, total_amount: 371.0, pickup_preference: 'Buyer Pickup', message: 'Immediate UPI payment upon weighing.', status: 'Pending', created_at: daysAgoIso(0.9) },
    { id: 6, listing_id: 5, buyer_id: 6, rate_per_kg: 18.0, total_amount: 360.0, pickup_preference: 'Buyer Pickup', message: 'Suitable for agricultural mulch recycling.', status: 'Pending', created_at: daysAgoIso(0.6) },
  ];

  const tracking_events = [
    { id: 1, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Batch Listed & Scanned', actor_name: 'Indu Seetala Patneedi', actor_role: 'household', location: 'Patavala Village, Kakinada', notes: 'AI verified 18.5 kg clean PET bottles.', created_at: daysAgoIso(10) },
    { id: 2, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Offer Accepted', actor_name: 'Indu Seetala Patneedi', actor_role: 'household', location: 'Patavala Village, Kakinada', notes: 'Accepted ₹29/kg offer from Godavari Polymer Recyclers.', created_at: daysAgoIso(8.8) },
    { id: 3, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Collector Assigned', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Kakinada & Samalkota', notes: 'Pickup scheduled for morning slot.', created_at: daysAgoIso(7.5) },
    { id: 4, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Picked Up', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Patavala Village, Kakinada', notes: 'Loaded 18.5 kg sealed sacks with QR tag attached.', created_at: daysAgoIso(6.5) },
    { id: 5, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Delivered to Recycler', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Visakhapatnam Industrial Estate', notes: 'Handed over to receiving gate #2.', created_at: daysAgoIso(4.2) },
    { id: 6, listing_id: 1, batch_code: 'RTK-2026-1001', stage: 'Recycled & Verified', actor_name: 'Godavari Polymer Recyclers', actor_role: 'recycler', location: 'Visakhapatnam Industrial Estate', notes: 'Confirmed weight 18.5 kg processed into rPET flakes. Payout released: ₹536.50.', created_at: daysAgoIso(3) },

    { id: 7, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Batch Listed & Scanned', actor_name: 'Surya Women SHG', actor_role: 'shg', location: 'Rajahmundry Rural', notes: 'AI verified 32.0 kg clean HDPE containers.', created_at: daysAgoIso(8) },
    { id: 8, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Offer Accepted', actor_name: 'Surya Women SHG', actor_role: 'shg', location: 'Rajahmundry Rural', notes: 'Accepted ₹38/kg offer from Godavari Polymer Recyclers.', created_at: daysAgoIso(6.8) },
    { id: 9, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Collector Assigned', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Rajahmundry Rural', notes: 'SHG pickup assigned.', created_at: daysAgoIso(5.2) },
    { id: 10, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Picked Up', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Rajahmundry Rural', notes: 'Collected and tagged 32.0 kg HDPE.', created_at: daysAgoIso(4.0) },
    { id: 11, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Delivered to Recycler', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Visakhapatnam Industrial Estate', notes: 'Delivered to sorting bay.', created_at: daysAgoIso(2.4) },
    { id: 12, listing_id: 2, batch_code: 'RTK-2026-1002', stage: 'Recycled & Verified', actor_name: 'Godavari Polymer Recyclers', actor_role: 'recycler', location: 'Visakhapatnam Industrial Estate', notes: 'Verified 32.0 kg HDPE shredded for irrigation pipes. Payout: ₹1,216.00.', created_at: daysAgoIso(1.5) },

    { id: 13, listing_id: 3, batch_code: 'RTK-2026-1003', stage: 'Batch Listed & Scanned', actor_name: 'Lakshmi Kirana Store', actor_role: 'shop', location: 'Pydah College Road, Kakinada', notes: 'Listed 24.0 kg slightly soiled PP tubs.', created_at: daysAgoIso(4) },
    { id: 14, listing_id: 3, batch_code: 'RTK-2026-1003', stage: 'Offer Accepted', actor_name: 'Lakshmi Kirana Store', actor_role: 'shop', location: 'Pydah College Road, Kakinada', notes: 'Accepted ₹23/kg offer from Godavari Polymer Recyclers.', created_at: daysAgoIso(3.2) },
    { id: 15, listing_id: 3, batch_code: 'RTK-2026-1003', stage: 'Collector Assigned', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Kakinada', notes: 'Assigned local pickup route.', created_at: daysAgoIso(2.2) },
    { id: 16, listing_id: 3, batch_code: 'RTK-2026-1003', stage: 'Picked Up', actor_name: 'Ramesh Eco Collector', actor_role: 'collector', location: 'Pydah College Road, Kakinada', notes: 'Loaded into collection van; en route to recycler.', created_at: daysAgoIso(1.0) },

    { id: 17, listing_id: 4, batch_code: 'RTK-2026-1004', stage: 'Batch Listed & Scanned', actor_name: 'Indu Seetala Patneedi', actor_role: 'household', location: 'Pydah College Area, Kakinada', notes: 'AI verified 14.0 kg clean PET bottles. Awaiting offer selection.', created_at: daysAgoIso(2) },
    { id: 18, listing_id: 5, batch_code: 'RTK-2026-1005', stage: 'Batch Listed & Scanned', actor_name: 'Lakshmi Kirana Store', actor_role: 'shop', location: 'Pydah College Road, Kakinada', notes: 'Listed 20.0 kg clean LDPE film.', created_at: daysAgoIso(1.5) },
    { id: 19, listing_id: 6, batch_code: 'RTK-2026-1006', stage: 'Batch Listed & Scanned', actor_name: 'Surya Women SHG', actor_role: 'shg', location: 'Rajahmundry Rural', notes: 'Listed 11.5 kg sorted HDPE caps.', created_at: daysAgoIso(0.8) },
  ];

  return { users, listings, offers, tracking_events };
}

let memoryStore = null;

function readStore() {
  if (memoryStore) return memoryStore;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.listings) && Array.isArray(parsed.offers) && Array.isArray(parsed.tracking_events)) {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch {
    // Fall through to seed creation
  }
  memoryStore = createInitialStore();
  writeStore(memoryStore);
  return memoryStore;
}

function writeStore(store) {
  memoryStore = store;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Handle storage quota limits on mobile by trimming embedded scan images
    try {
      const trimmed = {
        ...store,
        listings: store.listings.map((l) => ({
          ...l,
          image_path: l.image_path?.startsWith('data:') && l.image_path.length > 60000 ? '' : l.image_path,
        })),
      };
      localStorage.setItem(STORE_KEY, JSON.stringify(trimmed));
      memoryStore = trimmed;
    } catch {
      // Keep running smoothly from memoryStore
    }
  }
}

function nextId(arr) {
  return arr.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

function generateBatchCode(store) {
  const existing = new Set(store.listings.map((l) => l.batch_code));
  for (let i = 0; i < 50; i += 1) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const code = `RTK-2026-${num}`;
    if (!existing.has(code)) return code;
  }
  return `RTK-2026-${Date.now().toString().slice(-5)}`;
}

async function generateQrDataUrl(batchCode) {
  const passportUrl = `${getOrigin()}/passport/${batchCode}`;
  try {
    return await QRCode.toDataURL(passportUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#1A0540', light: '#FFFFFF' },
    });
  } catch {
    return '';
  }
}

function listSmartBuyerMatches(store, plasticType, weightKg) {
  const upper = String(plasticType || 'OTHER').toUpperCase();
  return store.users
    .filter((u) => ['recycler', 'buyer', 'municipality'].includes(u.role))
    .map((b) => {
      const materials = String(b.accepted_materials || '')
        .split(',')
        .map((m) => m.trim().toUpperCase())
        .filter(Boolean);
      const accepts = materials.includes(upper) || materials.includes('OTHER');
      if (!accepts) return null;
      let score = 60;
      if (materials.includes(upper)) score += 30;
      if (b.role === 'recycler') score += 8;
      else if (b.role === 'buyer') score += 5;
      if (weightKg !== null && weightKg !== undefined && Number(weightKg) >= 15 && b.role === 'recycler') score += 2;
      score = Math.min(99, score);
      return {
        id: b.id,
        name: b.name,
        role: b.role,
        organization: b.organization,
        location: b.location,
        phone: b.phone,
        accepted_materials: materials,
        match_score: score,
        match_reason:
          b.role === 'recycler'
            ? `Actively buys ${upper} • Direct recycling partner`
            : `Accepts ${upper} • Fast local offer`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.match_score - a.match_score);
}

async function hydrateListing(store, row) {
  const seller = store.users.find((u) => u.id === row.seller_id) || null;
  const assignedCollector = row.assigned_collector_id
    ? store.users.find((u) => u.id === row.assigned_collector_id) || null
    : null;
  const offers = store.offers
    .filter((o) => o.listing_id === row.id)
    .map((o) => {
      const buyer = store.users.find((u) => u.id === o.buyer_id);
      return {
        ...o,
        buyer_name: buyer?.name || 'Buyer',
        buyer_role: buyer?.role || 'buyer',
        buyer_org: buyer?.organization || '',
        buyer_location: buyer?.location || '',
      };
    })
    .sort((a, b) => b.rate_per_kg - a.rate_per_kg || String(b.created_at).localeCompare(String(a.created_at)));

  let circularRecommendations;
  try {
    circularRecommendations = JSON.parse(row.circular_recommendations_json || '{}');
  } catch {
    circularRecommendations = getCircularRecommendations(row.plastic_type, row.quality_grade);
  }
  if (!Array.isArray(circularRecommendations.recycling)) {
    circularRecommendations = getCircularRecommendations(row.plastic_type, row.quality_grade);
  }

  const rateInfo = PLASTIC_MARKET_RATES[row.plastic_type] || PLASTIC_MARKET_RATES.OTHER;
  const qrDataUrl = await generateQrDataUrl(row.batch_code);

  return {
    ...row,
    seller: seller ? { id: seller.id, name: seller.name, role: seller.role, location: seller.location, organization: seller.organization, phone: seller.phone } : null,
    assigned_collector: assignedCollector
      ? { id: assignedCollector.id, name: assignedCollector.name, role: assignedCollector.role, location: assignedCollector.location, organization: assignedCollector.organization, phone: assignedCollector.phone }
      : null,
    offers,
    offer_count: offers.length,
    circular_recommendations: circularRecommendations,
    co2_potential_kg: round2(rateInfo.co2_per_kg * Number(row.weight_kg)),
    passport_url: `${getOrigin()}/passport/${row.batch_code}`,
    qr_image_url: qrDataUrl,
    qr_data_url: qrDataUrl,
    smart_matches: listSmartBuyerMatches(store, row.plastic_type, row.weight_kg),
  };
}

function readImageMetricsAndThumb(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const width = img.naturalWidth || img.width || 640;
      const height = img.naturalHeight || img.height || 480;

      // Analysis canvas (128x128)
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 128, 128);
      const data = ctx.getImageData(0, 0, 128, 128).data;
      const pixels = 128 * 128;

      let rSum = 0; let gSum = 0; let bSum = 0; let sSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i]; const g = data[i + 1]; const b = data[i + 2];
        rSum += r; gSum += g; bSum += b;
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        sSum += mx === 0 ? 0 : ((mx - mn) / mx) * 255;
      }
      const rMean = rSum / pixels;
      const gMean = gSum / pixels;
      const bMean = bSum / pixels;
      const sMean = sSum / pixels;
      const brightness = (rMean + gMean + bMean) / 3;

      let rVar = 0; let gVar = 0; let bVar = 0;
      for (let i = 0; i < data.length; i += 4) {
        rVar += (data[i] - rMean) ** 2;
        gVar += (data[i + 1] - gMean) ** 2;
        bVar += (data[i + 2] - bMean) ** 2;
      }
      const colorVariance = (Math.sqrt(rVar / pixels) + Math.sqrt(gVar / pixels) + Math.sqrt(bVar / pixels)) / 3;

      // Lightweight thumbnail data URL for local preview persistence
      const thumbCanvas = document.createElement('canvas');
      const maxDim = 420;
      let tw = width; let th = height;
      if (tw > maxDim || th > maxDim) {
        const scale = maxDim / Math.max(tw, th);
        tw = Math.max(1, Math.round(tw * scale));
        th = Math.max(1, Math.round(th * scale));
      }
      thumbCanvas.width = tw;
      thumbCanvas.height = th;
      thumbCanvas.getContext('2d').drawImage(img, 0, 0, tw, th);
      let thumbUrl = '';
      try {
        thumbUrl = thumbCanvas.toDataURL('image/jpeg', 0.62);
      } catch {
        thumbUrl = '';
      }

      resolve({ width, height, brightness, sMean, colorVariance, thumbUrl });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0, brightness: 135, sMean: 45, colorVariance: 40, thumbUrl: '' });
    };
    img.src = url;
  });
}

export const localApi = {
  async health() {
    return {
      status: 'ok',
      mode: 'browser-demo',
      app: 'RETHINKR (Live Browser Demo)',
      integrations: {
        gemini_api: 'Browser canvas analysis active (connect FastAPI + GEMINI_API_KEY for live Gemini Vision)',
        watsonx_ai: 'RETHINKR circular engine active (watsonx.ai-ready)',
        database: 'Local browser storage active (syncs with FastAPI / Supabase when configured)',
      },
      plastic_rates: PLASTIC_MARKET_RATES,
      quality_multipliers: QUALITY_MULTIPLIERS,
    };
  },

  async getUsers(role) {
    const store = readStore();
    if (role) return store.users.filter((u) => u.role === role);
    return [...store.users];
  },

  async createUser(payload) {
    const store = readStore();
    const email = String(payload.email || '').trim().toLowerCase();
    const existing = store.users.find((u) => String(u.email).toLowerCase() === email);
    if (existing) {
      return { user: existing, existing: true };
    }
    const created = {
      id: nextId(store.users),
      name: String(payload.name || '').trim(),
      email,
      phone: String(payload.phone || '').trim(),
      role: payload.role,
      location: String(payload.location || '').trim(),
      organization: String(payload.organization || '').trim(),
      accepted_materials: String(payload.accepted_materials || '').trim().toUpperCase(),
      created_at: nowIso(),
    };
    store.users.push(created);
    writeStore(store);
    return { user: created, existing: false };
  },

  async estimate(payload) {
    const store = readStore();
    const est = calculateValueEstimate(payload.plastic_type, payload.quality_grade, payload.weight_kg ?? null);
    const recs = getCircularRecommendations(est.plastic_type, est.quality_grade);
    const matches = listSmartBuyerMatches(store, est.plastic_type, est.weight_kg);
    return { value_estimate: est, circular_recommendations: recs, smart_matches: matches };
  },

  async scanImage(file, weightKg = null, hint = '', fileHash = '') {
    const store = readStore();
    const numericWeight = Number(weightKg);
    const safeWeight = weightKg !== null && weightKg !== '' && Number.isFinite(numericWeight) && numericWeight > 0 ? numericWeight : null;

    const imageHash = (fileHash && String(fileHash).trim().toLowerCase()) || (await computeFileHash(file));
    const hintNormalized = String(hint || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const cacheKey = `${imageHash}:${BROWSER_MODEL_KEY}:${hintNormalized}`;
    const cache = readScanCache();

    if (cache[cacheKey]) {
      const hit = cache[cacheKey];
      const matches = hit.is_uncertain ? [] : listSmartBuyerMatches(store, hit.plastic_type, safeWeight);
      return {
        ...hit,
        image_hash: imageHash,
        cached: true,
        smart_matches: matches,
      };
    }

    const metrics = await readImageMetricsAndThumb(file);
    const combinedText = `${file?.name || ''} ${hint || ''}`.replace(/[_-]+/g, ' ').trim();

    let qualityGrade;
    let qualityNote;
    if (metrics.brightness > 145 && metrics.colorVariance < 58) {
      qualityGrade = 'Clean'; qualityNote = 'Surface appears bright and uniform with low visible residue.';
    } else if (metrics.brightness > 105) {
      qualityGrade = 'Slightly Soiled'; qualityNote = 'Minor surface/lighting variation detected.';
    } else if (metrics.colorVariance > 72) {
      qualityGrade = 'Crushed / Mixed'; qualityNote = 'High color/texture variation detected.';
    } else {
      qualityGrade = 'Heavily Contaminated'; qualityNote = 'Dark or heavily textured image detected.';
    }

    let matchedType = null;
    let matchedItems = [];
    if (combinedText) {
      for (const [code, pattern, items] of KEYWORD_RULES) {
        if (pattern.test(combinedText)) {
          matchedType = code;
          matchedItems = items;
          break;
        }
      }
    }

    let result;
    if (matchedType) {
      const est = calculateValueEstimate(matchedType, qualityGrade, safeWeight);
      const recs = getCircularRecommendations(matchedType, qualityGrade);
      result = {
        plastic_type: matchedType,
        is_uncertain: false,
        quality_grade: qualityGrade,
        confidence: null,
        summary: `Simulated Demo Mode match: explicit text cue suggests ${matchedType}. ${qualityNote} Image pixels alone were not used to verify the polymer — please confirm the resin code (#1–#7) manually.`,
        detected_items: [
          ...matchedItems,
          `Image dimensions: ${metrics.width}×${metrics.height} px`,
          'Simulated keyword match (not verified)',
        ],
        ai_source: 'browser-canvas-demo',
        ai_source_label: 'Demo Mode — Simulated Keyword Match (Not Verified)',
        model_key: BROWSER_MODEL_KEY,
        is_demo_fallback: true,
        is_simulated: true,
        image_path: metrics.thumbUrl,
        image_hash: imageHash,
        value_estimate: est,
        circular_recommendations: recs,
      };
    } else {
      result = {
        plastic_type: UNCERTAIN_TYPE,
        is_uncertain: true,
        quality_grade: qualityGrade,
        confidence: null,
        summary: `Plastic type uncertain. This image (${metrics.width}×${metrics.height} px) does not provide enough reliable evidence to identify the polymer in Demo Mode — basic color/brightness statistics cannot distinguish resins such as PET, HDPE, PP, LDPE, PVC, or PS. Please select the plastic type manually using its resin code (#1–#7), or configure a live vision model (GEMINI_API_KEY).`,
        detected_items: [
          `Image dimensions: ${metrics.width}×${metrics.height} px`,
          'No visible resin code or unambiguous text cue',
          'Manual plastic type selection required',
        ],
        ai_source: 'browser-canvas-demo',
        ai_source_label: 'Demo Mode — Simulated Local Analysis (Not Verified)',
        model_key: BROWSER_MODEL_KEY,
        is_demo_fallback: true,
        is_simulated: true,
        image_path: metrics.thumbUrl,
        image_hash: imageHash,
        value_estimate: null,
        circular_recommendations: null,
      };
    }

    cache[cacheKey] = result;
    writeScanCache(cache);

    return {
      ...result,
      cached: false,
      smart_matches: result.is_uncertain ? [] : listSmartBuyerMatches(store, result.plastic_type, safeWeight),
    };
  },

  async getListings({ plasticType = 'ALL', status = 'ALL', search = '' } = {}) {
    const store = readStore();
    const q = String(search || '').trim().toLowerCase();
    const rows = store.listings
      .filter((l) => {
        if (plasticType && plasticType !== 'ALL' && l.plastic_type !== plasticType.toUpperCase()) return false;
        if (status && status !== 'ALL' && l.status !== status) return false;
        if (q) {
          const hay = `${l.title} ${l.location} ${l.batch_code}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.id - a.id);

    return Promise.all(rows.map((r) => hydrateListing(store, r)));
  },

  async getListing(id) {
    const store = readStore();
    const row = store.listings.find((l) => String(l.id) === String(id));
    if (!row) throw new Error('Listing not found.');
    return hydrateListing(store, row);
  },

  async createListing(payload) {
    const store = readStore();
    const seller = store.users.find((u) => Number(u.id) === Number(payload.seller_id)) || store.users[0];
    if (!seller) throw new Error('Seller account not found.');

    const upper = String(payload.plastic_type || 'OTHER').toUpperCase();
    const plasticType = PLASTIC_MARKET_RATES[upper] ? upper : 'OTHER';
    const qualityGrade = QUALITY_MULTIPLIERS[payload.quality_grade] !== undefined ? payload.quality_grade : 'Slightly Soiled';
    const weightKg = round2(Math.max(0.1, Number(payload.weight_kg) || 1));

    const est = calculateValueEstimate(plasticType, qualityGrade, weightKg);
    const recs = getCircularRecommendations(plasticType, qualityGrade);
    const batchCode = generateBatchCode(store);
    const ts = nowIso();

    const listing = {
      id: nextId(store.listings),
      batch_code: batchCode,
      seller_id: seller.id,
      title: String(payload.title || `${qualityGrade} ${plasticType} Plastic Batch`).trim(),
      plastic_type: plasticType,
      quality_grade: qualityGrade,
      weight_kg: weightKg,
      estimated_min_value: est.estimated_min_value,
      estimated_max_value: est.estimated_max_value,
      estimated_rate_per_kg: est.estimated_rate_per_kg,
      ai_confidence: round2(payload.ai_confidence || 0),
      ai_source: payload.ai_source || 'manual-entry',
      ai_summary: String(payload.ai_summary || '').trim(),
      circular_recommendations_json: JSON.stringify(recs),
      location: String(payload.location || seller.location || 'Kakinada, AP').trim(),
      image_path: String(payload.image_path || '').trim(),
      notes: String(payload.notes || '').trim(),
      status: 'Listed',
      accepted_offer_id: null,
      assigned_collector_id: null,
      pickup_mode: payload.pickup_mode || 'Collector Pickup',
      pickup_notes: '',
      final_payout: null,
      recycler_confirmed_at: null,
      created_at: ts,
      updated_at: ts,
    };
    store.listings.push(listing);
    store.tracking_events.push({
      id: nextId(store.tracking_events),
      listing_id: listing.id,
      batch_code: batchCode,
      stage: 'Batch Listed & Scanned',
      actor_name: seller.name,
      actor_role: seller.role,
      location: listing.location,
      notes: `Listed ${weightKg.toFixed(1)} kg of ${qualityGrade.toLowerCase()} ${plasticType}. Unique QR Impact Passport created.`,
      created_at: ts,
    });
    writeStore(store);
    return hydrateListing(store, listing);
  },

  async submitOffer(listingId, payload) {
    const store = readStore();
    const listing = store.listings.find((l) => Number(l.id) === Number(listingId));
    if (!listing) throw new Error('Listing not found.');
    if (listing.status !== 'Listed') throw new Error('This batch already has an accepted offer.');

    const buyer = store.users.find((u) => Number(u.id) === Number(payload.buyer_id));
    if (!buyer) throw new Error('Buyer account not found.');

    const rate = round2(Math.max(0.5, Number(payload.rate_per_kg) || 1));
    store.offers.push({
      id: nextId(store.offers),
      listing_id: listing.id,
      buyer_id: buyer.id,
      rate_per_kg: rate,
      total_amount: round2(rate * Number(listing.weight_kg)),
      pickup_preference: payload.pickup_preference || 'Collector Pickup',
      message: String(payload.message || '').trim(),
      status: 'Pending',
      created_at: nowIso(),
    });
    writeStore(store);
    return hydrateListing(store, listing);
  },

  async acceptOffer(listingId, offerId) {
    const store = readStore();
    const listing = store.listings.find((l) => Number(l.id) === Number(listingId));
    if (!listing) throw new Error('Listing not found.');

    const offer = store.offers.find((o) => Number(o.id) === Number(offerId) && Number(o.listing_id) === Number(listingId));
    if (!offer) throw new Error('Offer not found.');

    const seller = store.users.find((u) => u.id === listing.seller_id);
    const buyer = store.users.find((u) => u.id === offer.buyer_id);
    const ts = nowIso();

    store.offers.forEach((o) => {
      if (o.listing_id === listing.id) {
        o.status = o.id === offer.id ? 'Accepted' : 'Rejected';
      }
    });
    listing.status = 'Offer Accepted';
    listing.accepted_offer_id = offer.id;
    listing.pickup_mode = offer.pickup_preference;
    listing.final_payout = offer.total_amount;
    listing.updated_at = ts;

    store.tracking_events.push({
      id: nextId(store.tracking_events),
      listing_id: listing.id,
      batch_code: listing.batch_code,
      stage: 'Offer Accepted',
      actor_name: seller?.name || 'Seller',
      actor_role: seller?.role || 'household',
      location: listing.location,
      notes: `Accepted ₹${offer.rate_per_kg.toFixed(2)}/kg (₹${offer.total_amount.toFixed(2)} est. payout) from ${buyer?.name || 'Buyer'}.`,
      created_at: ts,
    });
    writeStore(store);
    return hydrateListing(store, listing);
  },

  async updateStatus(listingId, payload) {
    const store = readStore();
    const listing = store.listings.find((l) => Number(l.id) === Number(listingId));
    if (!listing) throw new Error('Listing not found.');

    const actor = store.users.find((u) => Number(u.id) === Number(payload.actor_id));
    if (!actor) throw new Error('Actor user not found.');

    const ts = nowIso();
    if (payload.status === 'Recycled & Verified') {
      if (!['recycler', 'municipality'].includes(actor.role)) {
        throw new Error('Only a verified Recycler or Municipality role can confirm recycling completion.');
      }
      listing.recycler_confirmed_at = ts;
      if (payload.final_payout != null && Number(payload.final_payout) > 0) {
        listing.final_payout = round2(payload.final_payout);
      } else if (listing.final_payout == null) {
        listing.final_payout = round2(Number(listing.estimated_rate_per_kg) * Number(listing.weight_kg));
      }
    }

    listing.status = payload.status;
    listing.assigned_collector_id = payload.assigned_collector_id || listing.assigned_collector_id;
    listing.pickup_notes = String(payload.notes || '').trim() || listing.pickup_notes;
    listing.updated_at = ts;

    let noteText = String(payload.notes || '').trim() || `Batch moved to '${payload.status}'.`;
    if (payload.status === 'Recycled & Verified' && listing.final_payout != null) {
      noteText += ` Confirmed payout: ₹${listing.final_payout.toFixed(2)}. Counted toward Impact Dashboard.`;
    }

    store.tracking_events.push({
      id: nextId(store.tracking_events),
      listing_id: listing.id,
      batch_code: listing.batch_code,
      stage: payload.status,
      actor_name: actor.name,
      actor_role: actor.role,
      location: String(payload.location || '').trim() || listing.location,
      notes: noteText,
      created_at: ts,
    });
    writeStore(store);
    return hydrateListing(store, listing);
  },

  async getPassport(batchCode) {
    const store = readStore();
    const target = String(batchCode || '').trim().toUpperCase();
    const row = store.listings.find((l) => String(l.batch_code).toUpperCase() === target);
    if (!row) throw new Error('Plastic Impact Passport not found.');

    const hydrated = await hydrateListing(store, row);
    const events = store.tracking_events
      .filter((e) => e.listing_id === row.id)
      .sort((a, b) => a.id - b.id);

    return {
      ...hydrated,
      events,
      is_verified_recycled: row.status === 'Recycled & Verified' && Boolean(row.recycler_confirmed_at),
    };
  },

  async getImpact() {
    const store = readStore();
    let totalListedKg = 0;
    let verifiedRecycledKg = 0;
    let verifiedEarningsInr = 0;
    let verifiedCo2Kg = 0;
    let inProgressKg = 0;

    const byStatus = {};
    const byPlasticVerified = {};
    const byPlasticPipeline = {};

    for (const r of store.listings) {
      const w = Number(r.weight_kg) || 0;
      const p = r.plastic_type;
      const s = r.status;
      totalListedKg += w;
      byStatus[s] = (byStatus[s] || 0) + 1;
      byPlasticPipeline[p] = round2((byPlasticPipeline[p] || 0) + w);

      if (s === 'Recycled & Verified' && r.recycler_confirmed_at) {
        verifiedRecycledKg += w;
        verifiedEarningsInr += Number(r.final_payout) || 0;
        const co2Rate = (PLASTIC_MARKET_RATES[p] || PLASTIC_MARKET_RATES.OTHER).co2_per_kg;
        verifiedCo2Kg += w * co2Rate;
        byPlasticVerified[p] = round2((byPlasticVerified[p] || 0) + w);
      } else {
        inProgressKg += w;
      }
    }

    const participantsByRole = {};
    for (const u of store.users) {
      participantsByRole[u.role] = (participantsByRole[u.role] || 0) + 1;
    }

    const recentEvents = [...store.tracking_events]
      .sort((a, b) => b.id - a.id)
      .slice(0, 10);

    return {
      summary: {
        verified_recycled_kg: round2(verifiedRecycledKg),
        verified_earnings_inr: round2(verifiedEarningsInr),
        verified_co2_saved_kg: round2(verifiedCo2Kg),
        verified_batches: byStatus['Recycled & Verified'] || 0,
        in_progress_kg: round2(inProgressKg),
        total_listed_kg: round2(totalListedKg),
        total_batches: store.listings.length,
        pending_offers: store.offers.filter((o) => o.status === 'Pending').length,
        active_participants: store.users.length,
      },
      note: 'Processed kg, payout earnings, and CO₂ avoided reflect ONLY batches confirmed by a recycler.',
      by_status: byStatus,
      by_plastic_verified: byPlasticVerified,
      by_plastic_pipeline: byPlasticPipeline,
      participants_by_role: participantsByRole,
      recent_events: recentEvents,
    };
  },
};
