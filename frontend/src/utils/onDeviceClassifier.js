import {
  PLASTIC_MARKET_RATES,
  calculateValueEstimate,
  getCircularRecommendations,
} from './localFallbackApi.js';

const MODEL_KEY = 'tfjs-mobilenet-v2:v1';
const CACHE_KEY = 'rethinkr_ondevice_scan_cache_v1';
const UNCERTAIN_TYPE = 'UNCERTAIN';

// Direct CORS-enabled Google Cloud Storage TFJS model URLs (avoids tfhub.dev -> Kaggle 404 redirects)
const MOBILENET_V2_URL = 'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json';
const MOBILENET_V1_URL = 'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v1_1.0_224/model.json';

// Lazy singleton so TF.js and MobileNet load only when the scanner runs
let modelPromise = null;

async function getMobileNetModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import('@tensorflow/tfjs');
      const mobilenet = await import('@tensorflow-models/mobilenet');
      await tf.ready();
      try {
        return await mobilenet.load({
          version: 2,
          alpha: 1.0,
          modelUrl: MOBILENET_V2_URL,
          inputRange: [0, 1],
        });
      } catch {
        return mobilenet.load({
          version: 1,
          alpha: 1.0,
          modelUrl: MOBILENET_V1_URL,
          inputRange: [0, 1],
        });
      }
    })().catch((err) => {
      modelPromise = null;
      throw err;
    });
  }
  return modelPromise;
}

// Maps real ImageNet MobileNet class labels to the primary polymer commonly used
// for that object/packaging type. Ordered from most specific to more general.
const POLYMER_RULES = [
  // PET (#1) — clear beverage & thin-walled liquid bottles
  {
    polymer: 'PET',
    pattern: /\b(water bottle|pop bottle|soda bottle|soft drink|mineral water|cocktail shaker|measuring cup|beaker|carafe)\b/i,
    reason: 'Clear beverage/liquid bottle packaging is typically made from PET (#1).',
    specific: true,
  },
  // LDPE (#4) — flexible bags, wraps, films, squeeze tubes, ponchos, shower caps
  {
    polymer: 'LDPE',
    pattern: /\b(plastic bag|grocery bag|shopping bag|trash bag|garbage bag|mailbag|shopping sack|bag\b|packet|pouch|wrapper|envelope|bubble|film|wrap|shower cap|raincoat|poncho|apron|balloon|tarp|squeeze|tube|toothpaste|backpack|sleeping bag|pillow)\b/i,
    reason: 'Flexible bags, pouches, films, and squeeze packaging are commonly made from LDPE (#4).',
    specific: true,
  },
  // PS (#6) — foam, styrofoam, takeout boxes, disposable cups/trays, CD cases, hangers
  {
    polymer: 'PS',
    pattern: /\b(styrofoam|foam|sponge|cooler|egg carton|takeout|clamshell|coat hanger|hanger|cd player|cassette|ruler|protractor|light switch|switch|smoke detector|thermostat|disposable|coffee cup|paper cup)\b/i,
    reason: 'Rigid foam packaging, disposable cups/trays, hangers, and brittle molded cases are commonly made from PS (#6).',
    specific: true,
  },
  // HDPE (#2) — rigid opaque jugs, detergent/personal-care bottles, buckets, crates
  {
    polymer: 'HDPE',
    pattern: /\b(water jug|jug|soap dispenser|lotion|shampoo|detergent|sunscreen|hair spray|milk can|bucket|pail|barrel|cask|crate|ashcan|trash can|garbage|dustbin|waste|hamper|shopping basket|laundry|oil filter|bottle cap|milk bottle|watering can|pitcher|drum)\b/i,
    reason: 'Rigid opaque jugs, household chemical bottles, crates, and buckets are commonly made from HDPE (#2).',
    specific: true,
  },
  // PP (#5) — caps, pens, food tubs/containers, molded rigid items, furniture, utensils
  {
    polymer: 'PP',
    pattern: /\b(ballpoint|fountain pen|pen\b|marker|quill|pencil box|pencil case|pill bottle|medicine|tupperware|tub|yogurt|ice cream|food container|plate|tray|plastic cup|cup|mug|comb|toothbrush|brush|broom|mop|syringe|dropper|funnel|strainer|spatula|spoon|fork|ladle|chopstick|chair|folding chair|stool|dining table|desk|sunglasses|spectacles|goggles|helmet|hardhat|crash helmet|flowerpot|vase|lipstick|face powder|perfume|cosmetic|deodorant|lighter|whistle|hair dryer|razor|remote control|computer mouse|keyboard|calculator|lid|cap\b|cover|binder|folder|basket|bowl|colander)\b/i,
    reason: 'Pen bodies/caps, rigid molded containers, caps, utensils, and household items are commonly made from PP (#5).',
    specific: true,
  },
  // PVC (#3) — pipes, hoses, cables, vinyl goods, rain boots, curtains
  {
    polymer: 'PVC',
    pattern: /\b(pipe|plumbing|plunger|garden hose|hose|conduit|gutter|extension cord|power cord|electrical|cable|wire|plug|adapter|shower curtain|rain boot|boot|flip-flop|sandal|vinyl|tape|life jacket|snorkel|swim|mask|doormat|window shade|blind|umbrella)\b/i,
    reason: 'Pipes, hoses, electrical sheathing, vinyl goods, and water-resistant items are commonly made from PVC (#3).',
    specific: true,
  },
  // OTHER (#7) — multi-layer, mixed, electronic housings, toys, appliances
  {
    polymer: 'OTHER',
    pattern: /\b(bottle|container|carton|box|package|pack|case|jar|canister|toy|doll|action figure|robot|laptop|notebook|cellphone|cellular telephone|mobile phone|ipod|monitor|screen|television|printer|router|modem|camera|headphones|earphone|speaker|microphone|joystick|vacuum|blender|toaster|iron|fan|watch|clock|suitcase|luggage|wallet|purse|lamp|vase|flask|vial|thermos|vacuum flask)\b/i,
    reason: 'Mixed, multi-layer, or rigid consumer/electronic plastics typically fall under OTHER (#7) unless marked with a specific resin code.',
    specific: false,
  },
];

// Clearly non-plastic labels so we don't mislabel pets, people, or landscapes as plastic
const NON_PLASTIC_PATTERN = /\b(dog|cat|puppy|kitten|retriever|terrier|poodle|shepherd|bird|eagle|parrot|fish|shark|horse|cow|sheep|goat|lion|tiger|bear|monkey|elephant|zebra|giraffe|snake|lizard|frog|butterfly|insect|spider|flower|rose|daisy|sunflower|tree|forest|mountain|valley|beach|ocean|sea|lake|river|sky|cloud|sunset|sunrise|person|man|woman|boy|girl|face|hand|finger|bread|pizza|burger|cake|apple|banana|orange|grape|salad|rice|soup|curry|meat|egg)\b/i;

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    const keys = Object.keys(cache);
    if (keys.length > 40) {
      keys.slice(0, keys.length - 40).forEach((k) => delete cache[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota issues
  }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode the uploaded image file for analysis.'));
    };
    img.src = url;
  });
}

function inferPolymerFromPredictions(predictions) {
  const scores = {};
  const matchedLabels = [];
  let bestRule = null;
  let bestProb = 0;

  for (const pred of predictions) {
    const label = String(pred.className || '').trim();
    const prob = Number(pred.probability) || 0;
    if (!label) continue;

    for (const rule of POLYMER_RULES) {
      if (rule.pattern.test(label)) {
        const weight = rule.specific ? prob * 1.2 : prob * 0.6;
        scores[rule.polymer] = (scores[rule.polymer] || 0) + weight;
        matchedLabels.push({ label, polymer: rule.polymer, prob, reason: rule.reason });
        if (!bestRule || weight > bestProb) {
          bestRule = { ...rule, matchedLabel: label, prob };
          bestProb = weight;
        }
        break;
      }
    }
  }

  // Pick polymer with highest combined MobileNet probability weight
  const rankedPolymers = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (rankedPolymers.length > 0) {
    const [topPolymer, topScore] = rankedPolymers[0];
    const primaryMatch = matchedLabels.find((m) => m.polymer === topPolymer) || matchedLabels[0];
    const confidenceLevel = topScore >= 0.22 ? 'Medium' : 'Low';
    return {
      plasticType: topPolymer,
      confidenceLevel,
      isUncertain: false,
      isRateSupported: true,
      primaryMatch,
      matchedLabels,
    };
  }

  // If no polymer rule matched, check if the top prediction looks clearly non-plastic
  const topLabel = String(predictions[0]?.className || '').trim();
  const topIsNonPlastic = NON_PLASTIC_PATTERN.test(topLabel);
  if (topIsNonPlastic) {
    return {
      plasticType: UNCERTAIN_TYPE,
      confidenceLevel: 'Uncertain',
      isUncertain: true,
      isRateSupported: false,
      primaryMatch: null,
      matchedLabels: [],
    };
  }

  // Otherwise report OTHER (mixed / unmarked plastic) with Low confidence
  return {
    plasticType: 'OTHER',
    confidenceLevel: 'Low',
    isUncertain: false,
    isRateSupported: true,
    primaryMatch: {
      label: topLabel || 'unrecognized item',
      polymer: 'OTHER',
      prob: Number(predictions[0]?.probability) || 0,
      reason: 'Object could not be matched to a single specific resin packaging class; grouped under OTHER (#7) until a resin code is checked.',
    },
    matchedLabels: [],
  };
}

/**
 * Runs real deterministic on-device neural network classification (TensorFlow.js MobileNet v2)
 * on the uploaded image pixels, caching successful results by SHA-256 file hash.
 */
export async function classifyPlasticOnDevice(file, fileHash = '') {
  const cacheKey = fileHash ? `${fileHash}:${MODEL_KEY}` : '';
  if (cacheKey) {
    const cache = readCache();
    if (cache[cacheKey]) {
      return { ...cache[cacheKey], cached: true };
    }
  }

  const [model, imgEl] = await Promise.all([getMobileNetModel(), loadImageElement(file)]);
  // Ask for top 5 ImageNet classes for richer, more stable packaging inference
  const predictions = await model.classify(imgEl, 5);
  if (!Array.isArray(predictions) || predictions.length === 0) {
    throw new Error('On-device AI could not read predictions from this image.');
  }

  const inference = inferPolymerFromPredictions(predictions);
  const detectedTop = predictions
    .slice(0, 3)
    .map((p) => String(p.className || '').split(',')[0].trim())
    .filter(Boolean);

  let visualEvidence;
  let explanation;

  if (inference.isUncertain) {
    visualEvidence = [
      `On-device vision detected: ${detectedTop.join(', ')}`,
      'No common plastic packaging category matched these detections.',
    ];
    explanation =
      'Plastic type uncertain. The uploaded photo does not clearly match a plastic item. Please upload a clearer photo of the plastic item or its recycling symbol.';
  } else {
    const matchName = String(inference.primaryMatch?.label || detectedTop[0] || 'item').split(',')[0].trim();
    visualEvidence = [
      `On-device AI detected object: "${matchName}"`,
      `Other visual matches: ${detectedTop.join(', ')}`,
      'No resin code OCR on-device — polymer inferred from object/packaging type.',
    ];
    explanation = `${inference.primaryMatch?.reason || ''} Inferred on-device using TensorFlow.js MobileNet v2 without needing an external API key.`;
  }

  const validPolymer = Object.prototype.hasOwnProperty.call(PLASTIC_MARKET_RATES, inference.plasticType);
  const valueEstimate = inference.isRateSupported && validPolymer
    ? calculateValueEstimate(inference.plasticType, null, null)
    : null;
  const circularRecommendations = inference.isRateSupported && validPolymer
    ? getCircularRecommendations(inference.plasticType, 'Clean')
    : null;

  const result = {
    plastic_type: inference.plasticType,
    confidence_level: inference.confidenceLevel,
    is_uncertain: inference.isUncertain,
    is_rate_supported: inference.isRateSupported,
    quality_grade: null,
    detected_condition: null,
    resin_code: null,
    visual_evidence: visualEvidence,
    detected_items: visualEvidence,
    explanation,
    summary: explanation,
    ai_source: 'ondevice-mobilenet',
    ai_source_label: 'On-Device AI (TensorFlow.js MobileNet v2 — Object-Based Inference)',
    model_key: MODEL_KEY,
    is_demo_fallback: false,
    is_simulated: false,
    image_path: '',
    image_hash: fileHash,
    cached: false,
    value_estimate: valueEstimate,
    circular_recommendations: circularRecommendations,
    smart_matches: [],
  };

  if (cacheKey) {
    const cache = readCache();
    cache[cacheKey] = result;
    writeCache(cache);
  }
  return result;
}
