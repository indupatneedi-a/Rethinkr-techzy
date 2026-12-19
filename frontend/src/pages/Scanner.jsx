import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  CloudOff,
  Leaf,
  Loader2,
  Recycle,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import { api, formatINR } from '../api.js';
import { compressImage } from '../utils/imageCompress.js';
import { saveOfflineDraft } from '../utils/offlineQueue.js';
import { PlasticBadge } from '../components/StatusBadge.jsx';

const PLASTIC_TYPES = ['PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'];
const QUALITY_GRADES = ['Clean', 'Slightly Soiled', 'Crushed / Mixed', 'Heavily Contaminated'];

export default function Scanner({ activeUser, isOnline, showToast, onDraftSaved }) {
  const navigate = useNavigate();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [compressionInfo, setCompressionInfo] = useState(null);
  const [hint, setHint] = useState('');
  const [weightKg, setWeightKg] = useState(10);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  // Listing form (auto-filled after AI scan, editable manually)
  const [title, setTitle] = useState('');
  const [plasticType, setPlasticType] = useState('PET');
  const [qualityGrade, setQualityGrade] = useState('Clean');
  const [location, setLocation] = useState(activeUser?.location || 'Kakinada, AP');
  const [pickupMode, setPickupMode] = useState('Collector Pickup');
  const [notes, setNotes] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [recommendations, setRecommendations] = useState(null);
  const [smartMatches, setSmartMatches] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeUser?.location) {
      setLocation(activeUser.location);
    }
  }, [activeUser?.id]);

  // Live value & circular recommendation recalculation whenever type, grade, or weight changes
  useEffect(() => {
    const safeWeight = Number(weightKg);
    if (!Number.isFinite(safeWeight) || safeWeight <= 0 || !isOnline) return;
    const timer = setTimeout(() => {
      api.estimate({
        plastic_type: plasticType,
        quality_grade: qualityGrade,
        weight_kg: safeWeight,
      })
        .then((res) => {
          setEstimate(res?.value_estimate || null);
          setRecommendations(res?.circular_recommendations || null);
          setSmartMatches(Array.isArray(res?.smart_matches) ? res.smart_matches : []);
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [plasticType, qualityGrade, weightKg, isOnline]);

  const handleFileChange = async (e) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    const compressed = await compressImage(raw);
    setSelectedFile(compressed.file);
    setCompressionInfo(compressed);
    setPreviewUrl(URL.createObjectURL(compressed.file));
    setScanResult(null);
  };

  const handleRunScan = async () => {
    if (!selectedFile) {
      showToast('Please select or capture a plastic photo first.', 'error');
      return;
    }
    if (!isOnline) {
      showToast('AI analysis needs internet. Save the draft offline and sync later!', 'error');
      return;
    }
    setScanning(true);
    try {
      const res = await api.scanImage(selectedFile, Number(weightKg) || 5, hint);
      setScanResult(res);
      setPlasticType(res.plastic_type);
      setQualityGrade(res.quality_grade);
      setEstimate(res.value_estimate || null);
      setRecommendations(res.circular_recommendations || null);
      setSmartMatches(Array.isArray(res.smart_matches) ? res.smart_matches : []);
      if (!title.trim()) {
        setTitle(`${res.quality_grade} ${res.plastic_type} Plastic Batch`);
      }
      showToast(
        res.is_demo_fallback
          ? `Local Pillow scan complete: ${res.plastic_type} (${res.confidence}% est.)`
          : `Gemini AI detected ${res.plastic_type} (${res.confidence}% confidence)`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Scan failed.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveOffline = () => {
    saveOfflineDraft({
      seller_id: activeUser?.id || 1,
      title: title.trim() || `${qualityGrade} ${plasticType} Plastic Batch`,
      plastic_type: plasticType,
      quality_grade: qualityGrade,
      weight_kg: Number(weightKg) || 5,
      location: location.trim() || 'Kakinada, AP',
      pickup_mode: pickupMode,
      notes: notes.trim(),
      ai_confidence: scanResult?.confidence || 0,
      ai_source: scanResult?.ai_source || 'offline-draft',
      ai_summary: scanResult?.summary || 'Saved offline for low-connectivity sync.',
      image_path: scanResult?.image_path || '',
    });
    onDraftSaved?.();
    showToast('Draft saved locally! Sync it from the Impact Dashboard when online.', 'success');
  };

  const handleCreateListing = async (e) => {
    e.preventDefault();
    if (!activeUser) {
      showToast('Please select a user account from the top bar.', 'error');
      return;
    }
    if (!isOnline) {
      handleSaveOffline();
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createListing({
        seller_id: activeUser.id,
        title: title.trim() || `${qualityGrade} ${plasticType} Plastic Batch`,
        plastic_type: plasticType,
        quality_grade: qualityGrade,
        weight_kg: Number(weightKg) || 1,
        location: location.trim(),
        notes: notes.trim(),
        pickup_mode: pickupMode,
        ai_confidence: scanResult?.confidence || 0,
        ai_source: scanResult?.ai_source || 'manual-entry',
        ai_summary: scanResult?.summary || '',
        image_path: scanResult?.image_path || '',
      });
      showToast(`Batch ${created.batch_code} listed with QR Plastic Impact Passport!`, 'success');
      navigate(`/passport/${created.batch_code}`);
    } catch (err) {
      showToast(err.message || 'Could not create listing.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>AI Plastic Scanner &amp; Value Estimator</h1>
          <p className="page-subtitle">
            Upload or capture plastic waste, automatically compress for low bandwidth, estimate fair market value in ₹,
            explore circular product ideas, and list with a unique QR Plastic Impact Passport.
          </p>
        </div>
      </div>

      <div className="split-layout">
        {/* Left: Image Upload + Scan */}
        <div className="stack-md">
          <div className="card">
            <div className="row-between mb-1">
              <h3>1. Upload or Capture Plastic Photo</h3>
              <span className="badge badge-status-listed">Low-Bandwidth Ready</span>
            </div>

            <label className="dropzone" htmlFor="plastic-photo-input">
              {previewUrl ? (
                <img src={previewUrl} alt="Selected plastic waste preview" className="scan-preview" />
              ) : (
                <>
                  <Camera size={34} color="#7c3aed" />
                  <strong>Tap to upload photo or open phone camera</strong>
                  <span className="text-xs text-muted">
                    Supports JPEG, PNG, WebP • Auto-compressed before upload
                  </span>
                </>
              )}
              <input
                id="plastic-photo-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>

            {compressionInfo && (
              <div className="card card-emerald mt-1" style={{ padding: '0.6rem 0.85rem' }}>
                <p className="text-xs fw-700" style={{ margin: 0, color: '#065f46' }}>
                  Image prepared for mobile upload: {compressionInfo.originalKB} KB → {compressionInfo.compressedKB} KB
                  {compressionInfo.savedPercent > 0 ? ` (${compressionInfo.savedPercent}% bandwidth saved)` : ' (already lightweight)'}
                </p>
              </div>
            )}

            <div className="field mt-2">
              <label htmlFor="scan-hint">Optional item hint (improves local fallback accuracy)</label>
              <input
                id="scan-hint"
                type="text"
                placeholder="e.g., clear water bottles, detergent jugs, shrink wrap film..."
                value={hint}
                onChange={(e) => setHint(e.target.value)}
              />
            </div>

            <div className="row-wrap mt-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRunScan}
                disabled={scanning || !selectedFile}
                style={{ flex: 1 }}
              >
                {scanning ? <Loader2 size={17} className="spin" /> : <Sparkles size={17} />}
                {scanning ? 'Analyzing plastic...' : 'Analyze Plastic with AI'}
              </button>
              <label className="btn btn-secondary" htmlFor="plastic-photo-input">
                <Upload size={16} /> Change Photo
              </label>
            </div>

            {scanResult && (
              <div className={`card mt-2 ${scanResult.is_demo_fallback ? 'card-amber' : 'card-emerald'}`}>
                <div className="row-between mb-1">
                  <div className="row-wrap">
                    <PlasticBadge type={scanResult.plastic_type} />
                    <span className="badge badge-status-verified">
                      {scanResult.confidence}% est. confidence
                    </span>
                  </div>
                  <span className="text-xs fw-700">{scanResult.quality_grade}</span>
                </div>
                <p className="text-sm" style={{ margin: '0.35rem 0' }}>{scanResult.summary}</p>
                {Array.isArray(scanResult.detected_items) && scanResult.detected_items.length > 0 && (
                  <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0' }}>
                    <strong>Detected cues:</strong> {scanResult.detected_items.join(', ')}
                  </p>
                )}
                <p className="text-xs" style={{ margin: '0.45rem 0 0', opacity: 0.85 }}>
                  Engine: <strong>{scanResult.ai_source_label}</strong>
                </p>
              </div>
            )}
          </div>

          {/* Smart Buyer Matching preview */}
          {smartMatches.length > 0 && (
            <div className="card">
              <div className="row-between mb-1">
                <h3>Smart Buyer Matching ({plasticType})</h3>
                <span className="text-xs text-muted">Top verified buyers</span>
              </div>
              <div className="stack-sm">
                {smartMatches.slice(0, 3).map((b) => (
                  <div key={b.id} className="card card-lavender" style={{ padding: '0.7rem 0.9rem' }}>
                    <div className="row-between">
                      <div>
                        <strong className="text-sm">{b.name}</strong>
                        <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>
                          {b.location} • {b.match_reason}
                        </p>
                      </div>
                      <span className="badge badge-status-verified">{b.match_score}% match</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Value Estimator + Listing Form + Circular Recommendations */}
        <div className="stack-md">
          <form className="card form-grid" onSubmit={handleCreateListing}>
            <h3>2. Verify Details, Value &amp; List Batch</h3>

            <div className="field">
              <label htmlFor="listing-title">Batch Title</label>
              <input
                id="listing-title"
                type="text"
                placeholder="e.g., Clean PET bottles from village shop"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="plastic-type">Plastic Category</label>
                <select id="plastic-type" value={plasticType} onChange={(e) => setPlasticType(e.target.value)}>
                  {PLASTIC_TYPES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="quality-grade">Visible Condition</label>
                <select id="quality-grade" value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)}>
                  {QUALITY_GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="weight-kg">Manual Weight (kg)</label>
                <input
                  id="weight-kg"
                  type="number"
                  min="0.5"
                  max="50000"
                  step="0.5"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="pickup-mode">Preferred Handoff</label>
                <select id="pickup-mode" value={pickupMode} onChange={(e) => setPickupMode(e.target.value)}>
                  <option value="Collector Pickup">Collector Pickup</option>
                  <option value="Buyer Pickup">Buyer Pickup</option>
                  <option value="Seller Drop-off">Seller Drop-off</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="listing-location">Village / Area / City</label>
              <input
                id="listing-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="listing-notes">Notes for Collectors &amp; Buyers</label>
              <textarea
                id="listing-notes"
                rows="2"
                placeholder="Pickup timing, sacks packed, rinsed/dried status..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {estimate && (
              <div className="card card-emerald" style={{ padding: '0.9rem 1rem' }}>
                <div className="row-between">
                  <div>
                    <span className="text-xs fw-700" style={{ color: '#065f46' }}>
                      Estimated Market Value ({estimate.plastic_type} • {estimate.quality_grade})
                    </span>
                    <div className="value-highlight">
                      {formatINR(estimate.estimated_min_value)} – {formatINR(estimate.estimated_max_value)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="text-xs text-muted">Indicative rate</span>
                    <div className="fw-700 text-sm">₹{estimate.rate_min_per_kg}–₹{estimate.rate_max_per_kg}/kg</div>
                    <span className="text-xs" style={{ color: '#0f7a4a' }}>
                      ~{estimate.co2_potential_kg} kg CO₂ savings potential
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="row-wrap">
              <button type="submit" className="btn btn-emerald" disabled={submitting} style={{ flex: 1 }}>
                <CheckCircle2 size={17} />
                {submitting ? 'Generating QR Passport...' : 'List on Marketplace & Generate QR'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleSaveOffline}>
                <CloudOff size={16} /> Save Draft Offline
              </button>
            </div>
            <p className="helper-text" style={{ margin: 0 }}>
              Listing as: <strong>{activeUser?.name || 'Select a user'}</strong>. Final payout is negotiated through buyer offers and confirmed only after recycling.
            </p>
          </form>

          {/* Circular Product Recommendations */}
          {recommendations && (
            <div className="card">
              <div className="row-between mb-1">
                <div className="row-wrap">
                  <Wand2 size={18} color="#7c3aed" />
                  <h3>Circular Product Recommendations</h3>
                </div>
                <span className="text-xs text-muted">{recommendations.source_label}</span>
              </div>
              <p className="text-sm text-muted" style={{ margin: '0 0 0.85rem' }}>
                {recommendations.advisory}
              </p>

              <div className="stack-sm">
                <div>
                  <div className="text-xs fw-700 mb-1" style={{ color: '#0f7a4a', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Recycle size={13} /> RECYCLING
                  </div>
                  <div className="grid-2">
                    {Array.isArray(recommendations.recycling) && recommendations.recycling.map((item) => (
                      <div key={item.title} className="card card-emerald" style={{ padding: '0.65rem 0.8rem' }}>
                        <strong className="text-sm">{item.title}</strong>
                        <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs fw-700 mb-1 mt-1" style={{ color: '#5b21b6', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Leaf size={13} /> REUSE &amp; UPCYCLING
                  </div>
                  <div className="grid-2">
                    {[
                      ...(Array.isArray(recommendations.reuse) ? recommendations.reuse.slice(0, 1) : []),
                      ...(Array.isArray(recommendations.upcycling) ? recommendations.upcycling.slice(0, 1) : []),
                    ].map((item) => (
                      <div key={item.title} className="card card-lavender" style={{ padding: '0.65rem 0.8rem' }}>
                        <strong className="text-sm">{item.title}</strong>
                        <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
