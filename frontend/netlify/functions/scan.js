import { createHash } from 'node:crypto';
import {
  PLASTIC_MARKET_RATES,
  QUALITY_MULTIPLIERS,
  calculateValueEstimate,
  getCircularRecommendations,
} from '../../src/utils/localFallbackApi.js';

const UNCERTAIN_TYPE = 'UNCERTAIN';
const CONFIDENCE_LEVELS = new Set(['High', 'Medium', 'Low', 'Uncertain']);
const SUPPORTED_RATE_LEVELS = new Set(['High', 'Medium']);
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const ANALYSIS_PROMPT = `You are RETHINKR's automated plastic resin identification system.
Analyze the ACTUAL uploaded image carefully using visible evidence only:
1. Recycling symbols (chasing-arrows triangle) and embossed/printed resin identification codes (1/PET/PETE, 2/HDPE, 3/PVC/V, 4/LDPE, 5/PP, 6/PS, 7/OTHER).
2. Explicit material markings or abbreviations (for example: >PP<, >HDPE<, >PET<, >PE-LD<, >PS<, >PVC<).
3. Secondary visual cues such as packaging form, translucency, rigidity, surface finish, seams, or foam structure.

Strict reliability rules:
- Prioritize accuracy over always returning a plastic type.
- If a readable recycling symbol / resin code / material marking is clearly visible, use it as strong evidence and quote it exactly in \`resin_code\`. Never invent or guess a recycling code if it is not clearly legible.
- Do NOT assign \`High\` confidence based only on object shape, color, or appearance. \`High\` requires a clearly readable resin code or explicit material marking.
- \`Medium\` may be used only for unmistakable, standardized packaging where polymer identity is strongly supported by multiple visual features (e.g., clear ribbed PET beverage bottle with neck ring).
- For unmarked, ambiguous, blurry, dark, partial, or non-plastic items (such as an unmarked pen cap or loose fragment), return \`plastic_type\`: "UNCERTAIN", \`confidence_level\`: "Uncertain" (or "Low" only if there is weak indirect evidence), and \`resin_code\`: null.
- For \`detected_condition\`, report one of Clean, Slightly Soiled, Crushed / Mixed, Heavily Contaminated ONLY if clearly visible in the photo; otherwise return "Unknown".
- Keep \`visual_evidence\` strictly factual (2-4 concise observations of what is actually seen in the photo).
- Keep \`explanation\` brief (1-2 sentences) explaining why the identification was made or why it is uncertain.`;

const GEMINI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    plastic_type: {
      type: 'STRING',
      enum: ['PET', 'HDPE', 'PVC', 'LDPE', 'PP', 'PS', 'OTHER', 'UNCERTAIN'],
    },
    confidence_level: {
      type: 'STRING',
      enum: ['High', 'Medium', 'Low', 'Uncertain'],
    },
    resin_code: {
      type: 'STRING',
      nullable: true,
    },
    detected_condition: {
      type: 'STRING',
      enum: ['Clean', 'Slightly Soiled', 'Crushed / Mixed', 'Heavily Contaminated', 'Unknown'],
    },
    visual_evidence: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    explanation: {
      type: 'STRING',
    },
  },
  required: [
    'plastic_type',
    'confidence_level',
    'resin_code',
    'detected_condition',
    'visual_evidence',
    'explanation',
  ],
};

// Warm-instance cache keyed by (imageHash, modelKey)
const scanCache = new Map();

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function extractJsonBlock(text) {
  const cleaned = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

async function discoverFallbackModel(apiKey, failedModel) {
  try {
    const resp = await fetch(`${GEMINI_BASE}/models`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const models = Array.isArray(data?.models) ? data.models : [];
    const candidates = models
      .filter((m) => {
        const name = String(m?.name || '');
        const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        if (!methods.includes('generateContent')) return false;
        const short = name.replace(/^models\//, '');
        if (!short.startsWith('gemini-') || short === failedModel) return false;
        if (/embedding|imagen|veo|tts|audio|live|aqa|image-generation/i.test(short)) return false;
        return /flash|pro/i.test(short);
      })
      .map((m) => String(m.name).replace(/^models\//, ''));

    // Prefer stable flash models first, then other flash, then pro
    candidates.sort((a, b) => {
      const score = (id) => {
        let s = 0;
        if (/flash/i.test(id)) s += 20;
        if (!/preview|exp/i.test(id)) s += 10;
        if (/lite/i.test(id)) s -= 2;
        return s;
      };
      return score(b) - score(a) || b.localeCompare(a);
    });
    return candidates[0] || null;
  } catch {
    return null;
  }
}

async function callGeminiModel(apiKey, model, mimeType, base64Data) {
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const payload = {
    contents: [
      {
        parts: [
          { text: ANALYSIS_PROMPT },
          { inline_data: { mime_type: mimeType, data: base64Data } },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.0,
      topK: 1,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    },
  };

  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });
}

function normalizeCondition(raw) {
  const val = String(raw || '').trim();
  return Object.prototype.hasOwnProperty.call(QUALITY_MULTIPLIERS, val) ? val : null;
}

function normalizeConfidence(raw) {
  const s = String(raw || '').trim();
  const cap = s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  return CONFIDENCE_LEVELS.has(cap) ? cap : 'Uncertain';
}

export default async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ detail: 'Method not allowed. Use POST with multipart/form-data.' }, 405);
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  if (!apiKey) {
    return jsonResponse(
      {
        detail:
          'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Netlify Site settings → Environment variables (or backend/.env locally) and redeploy.',
      },
      503
    );
  }

  let formData;
  try {
    formData = await req.formData();
  } catch {
    return jsonResponse({ detail: 'Expected multipart/form-data upload containing an image.' }, 400);
  }

  const file = formData.get('image');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return jsonResponse({ detail: 'Please upload a valid image file (JPEG, PNG, or WebP).' }, 400);
  }

  const contentType = String(file.type || 'image/jpeg');
  if (!contentType.startsWith('image/')) {
    return jsonResponse({ detail: 'Please upload a valid image file (JPEG, PNG, or WebP).' }, 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0) {
    return jsonResponse({ detail: 'Uploaded image is empty.' }, 400);
  }
  if (buffer.length > 10 * 1024 * 1024) {
    return jsonResponse({ detail: 'Image too large. Max size is 10 MB.' }, 400);
  }

  const clientHash = String(formData.get('file_hash') || '').trim().toLowerCase();
  const computedHash = createHash('sha256').update(buffer).digest('hex');
  const imageHash = clientHash.length >= 16 && clientHash.length <= 128 ? clientHash : computedHash;

  const configuredModel = (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  const cacheKey = `${imageHash}:${configuredModel}:v4`;
  if (scanCache.has(cacheKey)) {
    return jsonResponse({ ...scanCache.get(cacheKey), image_hash: imageHash, cached: true });
  }

  const base64Data = buffer.toString('base64');
  let activeModel = configuredModel;
  let resp;
  try {
    resp = await callGeminiModel(apiKey, activeModel, contentType, base64Data);
    if (resp.status === 404) {
      const discovered = await discoverFallbackModel(apiKey, activeModel);
      if (discovered) {
        activeModel = discovered;
        resp = await callGeminiModel(apiKey, activeModel, contentType, base64Data);
      }
    }
  } catch (err) {
    return jsonResponse(
      { detail: `Could not reach the Gemini API service: ${err?.message || String(err)}` },
      502
    );
  }

  if (!resp.ok) {
    let errDetail = '';
    try {
      const errJson = await resp.json();
      errDetail = errJson?.error?.message || '';
    } catch {
      errDetail = '';
    }
    return jsonResponse(
      {
        detail: `Gemini API error (${resp.status}) using model '${activeModel}'${errDetail ? `: ${errDetail}` : ''}`,
      },
      502
    );
  }

  let text = '';
  try {
    const data = await resp.json();
    text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } catch {
    return jsonResponse({ detail: 'Gemini API returned an unexpected response structure.' }, 502);
  }

  const parsed = extractJsonBlock(text);
  if (!parsed) {
    return jsonResponse({ detail: 'Gemini API did not return valid JSON classification output.' }, 502);
  }

  const rawType = String(parsed.plastic_type || UNCERTAIN_TYPE).toUpperCase().trim();
  let confidenceLevel = normalizeConfidence(parsed.confidence_level);
  const rawResin = parsed.resin_code;
  let resinCode =
    rawResin && !['null', 'none', 'n/a'].includes(String(rawResin).trim().toLowerCase())
      ? String(rawResin).trim()
      : null;

  // Guardrail: never allow High confidence without a legible resin code / marking
  if (confidenceLevel === 'High' && !resinCode) {
    confidenceLevel = 'Medium';
  }

  let plasticType = rawType;
  if (!Object.prototype.hasOwnProperty.call(PLASTIC_MARKET_RATES, rawType) || rawType === UNCERTAIN_TYPE || confidenceLevel === 'Uncertain') {
    plasticType = UNCERTAIN_TYPE;
    confidenceLevel = 'Uncertain';
    resinCode = null;
  }

  const isUncertain = plasticType === UNCERTAIN_TYPE || confidenceLevel === 'Uncertain';
  const isRateSupported = !isUncertain && SUPPORTED_RATE_LEVELS.has(confidenceLevel);
  const detectedCondition = normalizeCondition(parsed.detected_condition);
  const rawEvidence = Array.isArray(parsed.visual_evidence) ? parsed.visual_evidence : [];
  const evidence = rawEvidence.map((item) => String(item).trim()).filter(Boolean).slice(0, 4);

  let explanation = String(parsed.explanation || '').trim();
  if (!isRateSupported) {
    const tip = 'Please upload a clearer, well-lit close-up of the recycling symbol or material marking.';
    if (isUncertain && !explanation) {
      explanation = `Plastic type uncertain. ${tip}`;
    } else if (isUncertain && !explanation.toLowerCase().includes('uncertain')) {
      explanation = `Plastic type uncertain. ${explanation} ${tip}`;
    } else if (!isUncertain && !explanation.toLowerCase().includes('clearer')) {
      explanation = `${explanation} ${tip}`.trim();
    }
  }

  const weightVal = Number(formData.get('weight_kg'));
  const safeWeight = Number.isFinite(weightVal) && weightVal > 0 ? weightVal : null;
  const valueEstimate = isRateSupported
    ? calculateValueEstimate(plasticType, detectedCondition, safeWeight)
    : null;
  const circularRecommendations = isRateSupported
    ? getCircularRecommendations(plasticType, detectedCondition || 'Clean')
    : null;

  const result = {
    plastic_type: plasticType,
    confidence_level: confidenceLevel,
    is_uncertain: isUncertain,
    is_rate_supported: isRateSupported,
    quality_grade: detectedCondition,
    detected_condition: detectedCondition,
    resin_code: resinCode,
    visual_evidence: evidence,
    detected_items: evidence,
    explanation,
    summary: explanation,
    ai_source: 'gemini-api',
    ai_source_label: `Google Gemini API (${activeModel})`,
    model_key: `gemini:${activeModel}:v4`,
    is_demo_fallback: false,
    is_simulated: false,
    image_path: '',
    image_hash: imageHash,
    cached: false,
    value_estimate: valueEstimate,
    circular_recommendations: circularRecommendations,
    smart_matches: [],
  };

  if (scanCache.size > 50) {
    const firstKey = scanCache.keys().next().value;
    scanCache.delete(firstKey);
  }
  scanCache.set(cacheKey, result);
  return jsonResponse(result, 200);
};

export const config = {
  path: '/api/ai/scan',
};
