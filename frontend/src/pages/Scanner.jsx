import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  CloudOff,
  Leaf,
  Loader2,
  Recycle,
  RefreshCw,
  Upload,
  Wand2,
} from 'lucide-react';
import { api } from '../api.js';
import { compressImage } from '../utils/imageCompress.js';
import { computeFileHash } from '../utils/imageHash.js';
import { saveOfflineDraft } from '../utils/offlineQueue.js';
import { PlasticBadge } from '../components/StatusBadge.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const PLASTIC_TYPES = ['PET', 'HDPE', 'PVC', 'LDPE', 'PP', 'PS', 'OTHER'];
const QUALITY_GRADES = ['Clean', 'Slightly Soiled', 'Crushed / Mixed', 'Heavily Contaminated'];
const PICKUP_MODES = ['Collector Pickup', 'Buyer Pickup', 'Seller Drop-off'];

const CONFIDENCE_BADGE_STYLE = {
  High: { background: '#d1fae5', color: '#065f46', border: '1px solid #10b981' },
  Medium: { background: '#ede9fe', color: '#5b21b6', border: '1px solid #a78bfa' },
  Low: { background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b' },
  Uncertain: { background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b' },
};

export default function Scanner({ activeUser, isOnline, showToast, onDraftSaved }) {
  const { t, qualityLabel, pickupLabel } = useLanguage();
  const navigate = useNavigate();
  const scanRequestIdRef = useRef(0);

  const [selectedFile, setSelectedFile] = useState(null);
  const [originalFileHash, setOriginalFileHash] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [compressionInfo, setCompressionInfo] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState('');

  // Listing details (auto-populated from Gemini identification)
  const [title, setTitle] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [location, setLocation] = useState(activeUser?.location || 'Kakinada, AP');
  const [pickupMode, setPickupMode] = useState('Collector Pickup');
  const [notes, setNotes] = useState('');
  const [overridePlasticType, setOverridePlasticType] = useState('');
  const [overrideCondition, setOverrideCondition] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (activeUser?.location) {
      setLocation(activeUser.location);
    }
  }, [activeUser?.id]);

  // Clean up object URLs on change/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const confidenceLevel = scanResult?.confidence_level || 'Uncertain';
  const isUncertain =
    Boolean(scanResult) &&
    (Boolean(scanResult.is_uncertain) ||
      String(scanResult.plastic_type || '').toUpperCase() === 'UNCERTAIN' ||
      confidenceLevel === 'Uncertain');
  const isRateSupported = Boolean(
    scanResult &&
      scanResult.is_rate_supported &&
      !isUncertain &&
      scanResult.value_estimate
  );
  const detectedPlastic =
    scanResult && !isUncertain ? scanResult.plastic_type : '';
  const detectedCondition =
    scanResult?.detected_condition &&
    QUALITY_GRADES.includes(scanResult.detected_condition)
      ? scanResult.detected_condition
      : '';
  const estimate = isRateSupported ? scanResult.value_estimate : null;
  const recommendations = isRateSupported ? scanResult.circular_recommendations : null;
  const smartMatches =
    isRateSupported && Array.isArray(scanResult?.smart_matches)
      ? scanResult.smart_matches
      : [];

  const effectivePlasticType = overridePlasticType || detectedPlastic;
  const effectiveCondition = overrideCondition || detectedCondition || 'Slightly Soiled';
  const canListBatch = Boolean(effectivePlasticType && PLASTIC_TYPES.includes(effectivePlasticType));

  const runAutomaticScan = async (fileToScan, fileHash) => {
    if (!fileToScan) return;
    if (!isOnline) {
      setScanError(t('scanner.offlineScanErr'));
      showToast(t('scanner.offlineScanErr'), 'error');
      return;
    }

    const reqId = ++scanRequestIdRef.current;
    setScanning(true);
    setScanError('');
    setScanResult(null);
    setOverridePlasticType('');
    setOverrideCondition('');

    try {
      const res = await api.scanImage(fileToScan, undefined, fileHash);
      if (reqId !== scanRequestIdRef.current) return;

      setScanResult(res);
      const resIsUncertain =
        Boolean(res.is_uncertain) ||
        String(res.plastic_type || '').toUpperCase() === 'UNCERTAIN' ||
        res.confidence_level === 'Uncertain';

      if (resIsUncertain || !res.is_rate_supported) {
        setTitle('');
        showToast(t('scanner.uncertainToast'), 'info');
      } else {
        const condPrefix =
          res.detected_condition && QUALITY_GRADES.includes(res.detected_condition)
            ? `${res.detected_condition} `
            : '';
        setTitle(`${condPrefix}${res.plastic_type} Plastic Batch`);
        showToast(`${res.plastic_type} • ${res.confidence_level}`, 'success');
      }
    } catch (err) {
      if (reqId !== scanRequestIdRef.current) return;
      const msg = err?.message || t('scanner.scanFailedErr');
      setScanError(msg);
      showToast(msg, 'error');
    } finally {
      if (reqId === scanRequestIdRef.current) {
        setScanning(false);
      }
    }
  };

  const handleFileChange = async (e) => {
    const raw = e.target.files?.[0];
    // Reset input value so re-selecting the exact same file still fires onChange
    e.target.value = '';
    if (!raw) return;

    const [fileHash, compressed] = await Promise.all([
      computeFileHash(raw),
      compressImage(raw),
    ]);

    setOriginalFileHash(fileHash);
    setSelectedFile(compressed.file);
    setCompressionInfo(compressed);
    setPreviewUrl(URL.createObjectURL(compressed.file));
    await runAutomaticScan(compressed.file, fileHash);
  };

  const handleSaveOffline = () => {
    if (!canListBatch) {
      showToast(t('scanner.uncertainListingErr'), 'error');
      return;
    }
    const numericWeight = Number(weightKg);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
      showToast(t('scanner.enterWeightErr'), 'error');
      return;
    }
    saveOfflineDraft({
      seller_id: activeUser?.id || 1,
      title: title.trim() || `${effectivePlasticType} Plastic Batch`,
      plastic_type: effectivePlasticType,
      quality_grade: effectiveCondition,
      weight_kg: numericWeight,
      location: location.trim() || 'Kakinada, AP',
      pickup_mode: pickupMode,
      notes: notes.trim(),
      ai_confidence: 0,
      ai_source: scanResult?.ai_source || 'offline-draft',
      ai_summary: scanResult?.explanation || scanResult?.summary || '',
      image_path: scanResult?.image_path || '',
    });
    onDraftSaved?.();
    showToast(t('scanner.draftSavedMsg'), 'success');
  };

  const handleCreateListing = async (e) => {
    e.preventDefault();
    if (!activeUser) {
      showToast(t('scanner.selectUser'), 'error');
      return;
    }
    if (!canListBatch) {
      showToast(t('scanner.uncertainListingErr'), 'error');
      return;
    }
    if (!isOnline) {
      handleSaveOffline();
      return;
    }
    const numericWeight = Number(weightKg);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
      showToast(t('scanner.enterWeightErr'), 'error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await api.createListing({
        seller_id: activeUser.id,
        title: title.trim() || `${effectivePlasticType} Plastic Batch`,
        plastic_type: effectivePlasticType,
        quality_grade: effectiveCondition,
        weight_kg: numericWeight,
        location: location.trim(),
        notes: notes.trim(),
        pickup_mode: pickupMode,
        ai_confidence: 0,
        ai_source: scanResult?.ai_source || 'gemini-api',
        ai_summary: scanResult?.explanation || scanResult?.summary || '',
        image_path: scanResult?.image_path || '',
      });
      showToast(`${created.batch_code} ✓`, 'success');
      navigate(`/passport/${created.batch_code}`);
    } catch (err) {
      showToast(err.message || 'Could not create listing.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const evidenceList = Array.isArray(scanResult?.visual_evidence)
    ? scanResult.visual_evidence
    : Array.isArray(scanResult?.detected_items)
      ? scanResult.detected_items
      : [];

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>{t('scanner.title')}</h1>
          <p className="page-subtitle">{t('scanner.subtitle')}</p>
        </div>
      </div>

      <div className="split-layout">
        <div className="stack-md">
          <div className="card">
            <div className="row-between mb-1">
              <h3>{t('scanner.step1Title')}</h3>
              <span className="badge badge-status-listed">{t('scanner.autoDetectBadge')}</span>
            </div>

            <label className="dropzone" htmlFor="plastic-photo-input">
              {previewUrl ? (
                <img src={previewUrl} alt="Selected plastic waste preview" className="scan-preview" />
              ) : (
                <>
                  <Camera size={34} color="#7c3aed" />
                  <strong>{t('scanner.dropzoneTitle')}</strong>
                  <span className="text-xs text-muted">{t('scanner.dropzoneSub')}</span>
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
                  {t('scanner.imgPrepared')} {compressionInfo.originalKB} KB → {compressionInfo.compressedKB} KB
                  {compressionInfo.savedPercent > 0
                    ? ` (${compressionInfo.savedPercent}% ${t('scanner.bwSaved')})`
                    : ` (${t('scanner.alreadyLight')})`}
                </p>
              </div>
            )}

            {selectedFile && (
              <div className="row-wrap mt-2">
                <label className="btn btn-secondary" htmlFor="plastic-photo-input" style={{ flex: 1, justifyContent: 'center' }}>
                  <Upload size={16} /> {t('scanner.changePhoto')}
                </label>
                {scanError && !scanning && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => runAutomaticScan(selectedFile, originalFileHash)}
                  >
                    <RefreshCw size={16} /> {t('scanner.retryBtn')}
                  </button>
                )}
              </div>
            )}

            {scanning && (
              <div className="card card-lavender mt-2" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Loader2 size={18} className="spin" color="#5b21b6" />
                <div>
                  <strong className="text-sm">{t('scanner.analyzing')}</strong>
                  <p className="text-xs text-muted" style={{ margin: '2px 0 0' }}>
                    {t('scanner.analyzingSub')}
                  </p>
                </div>
              </div>
            )}

            {scanError && !scanning && (
              <div className="card card-amber mt-2" role="alert">
                <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start' }}>
                  <AlertCircle size={18} color="#92400e" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong className="text-sm" style={{ color: '#92400e' }}>
                      {t('scanner.analysisErrorTitle')}
                    </strong>
                    <p className="text-xs" style={{ margin: '4px 0 0', color: '#78350f' }}>
                      {scanError}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {scanResult && !scanning && (
              <div className={`card mt-2 ${isRateSupported ? 'card-emerald' : 'card-amber'}`}>
                <div className="row-between mb-1" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                  <div className="row-wrap">
                    <PlasticBadge type={isUncertain ? 'UNCERTAIN' : scanResult.plastic_type} />
                    <span
                      className="badge"
                      style={CONFIDENCE_BADGE_STYLE[confidenceLevel] || CONFIDENCE_BADGE_STYLE.Uncertain}
                    >
                      {t('scanner.confidenceLabel')}: {confidenceLevel}
                    </span>
                    {scanResult.resin_code && !isUncertain && (
                      <span className="badge badge-status-listed">
                        {t('scanner.markingLabel')}: {scanResult.resin_code}
                      </span>
                    )}
                  </div>
                  {detectedCondition && (
                    <span className="text-xs fw-700">{qualityLabel(detectedCondition)}</span>
                  )}
                </div>

                {!isRateSupported && (
                  <p className="text-sm fw-700" style={{ margin: '0.35rem 0 0.25rem', color: '#92400e' }}>
                    {isUncertain ? t('scanner.uncertainTitle') : `${scanResult.plastic_type} — ${t('scanner.lowConfidenceNote')}`}
                  </p>
                )}

                <p className="text-sm" style={{ margin: '0.35rem 0' }}>
                  {scanResult.explanation || scanResult.summary}
                </p>

                {evidenceList.length > 0 && (
                  <div style={{ marginTop: '0.5rem' }}>
                    <strong className="text-xs">{t('scanner.evidenceLabel')}</strong>
                    <ul className="text-xs text-muted" style={{ margin: '0.25rem 0 0', paddingLeft: '1.15rem' }}>
                      {evidenceList.map((item, idx) => (
                        <li key={`${idx}-${item}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!isRateSupported && (
                  <p className="text-xs" style={{ margin: '0.55rem 0 0', color: '#92400e' }}>
                    {t('scanner.clearPhotoTip')}
                  </p>
                )}

                <p className="text-xs" style={{ margin: '0.55rem 0 0', opacity: 0.8 }}>
                  {t('scanner.engine')} <strong>{scanResult.ai_source_label}</strong>
                  {scanResult.cached ? ` • ${t('scanner.cachedResult')}` : ''}
                </p>
              </div>
            )}
          </div>

          {smartMatches.length > 0 && (
            <div className="card">
              <div className="row-between mb-1">
                <h3>{t('scanner.smartMatching')} ({scanResult.plastic_type})</h3>
                <span className="text-xs text-muted">{t('scanner.topBuyers')}</span>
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
                      <span className="badge badge-status-verified">{b.match_score}% {t('scanner.match')}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="stack-md">
          {/* Indicative Market Rate card — shown ONLY when plastic type is sufficiently supported */}
          {isRateSupported && estimate && (() => {
            const ratePerKg = Number(estimate.estimated_rate_per_kg);
            const formattedRate = Number.isFinite(ratePerKg)
              ? Number(ratePerKg.toFixed(2)).toString()
              : '—';

            return (
              <div className="card card-emerald" style={{ padding: '1rem 1.15rem' }}>
                <div className="stack-sm" style={{ gap: '0.2rem' }}>
                  <span className="text-xs fw-700" style={{ color: '#065f46' }}>
                    {t('scanner.estMarketRate')}
                  </span>
                  <div className="text-sm fw-700" style={{ color: '#064e3b' }}>
                    {estimate.plastic_type}
                    {estimate.quality_grade ? ` • ${qualityLabel(estimate.quality_grade)}` : ''}
                  </div>
                  <div className="value-highlight">
                    {formattedRate} ₹/{t('common.kg')}
                  </div>
                  <span className="text-xs text-muted">
                    {t('scanner.indicativeRate')}
                  </span>
                </div>
              </div>
            );
          })()}

          {scanResult && !scanning && !isRateSupported && (
            <div className="card card-amber" style={{ padding: '1rem 1.15rem' }}>
              <div className="stack-sm" style={{ gap: '0.25rem' }}>
                <span className="text-sm fw-700" style={{ color: '#92400e' }}>
                  {t('scanner.uncertainTitle')}
                </span>
                <span className="text-xs" style={{ color: '#78350f' }}>
                  {t('scanner.uncertainRateNote')}
                </span>
              </div>
            </div>
          )}

          {recommendations && (
            <div className="card">
              <div className="row-between mb-1">
                <div className="row-wrap">
                  <Wand2 size={18} color="#7c3aed" />
                  <h3>{t('scanner.circularTitle')}</h3>
                </div>
                <span className="text-xs text-muted">{recommendations.source_label}</span>
              </div>
              <p className="text-sm text-muted" style={{ margin: '0 0 0.85rem' }}>
                {recommendations.advisory}
              </p>

              <div className="stack-sm">
                <div>
                  <div className="text-xs fw-700 mb-1" style={{ color: '#0f7a4a', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Recycle size={13} /> {t('scanner.recycling')}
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
                    <Leaf size={13} /> {t('scanner.reuseUpcycling')}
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

          {canListBatch && (
            <form className="card form-grid" onSubmit={handleCreateListing}>
              <h3>{t('scanner.step2Title')}</h3>

              <div className="row-wrap" style={{ gap: '0.45rem' }}>
                <PlasticBadge type={effectivePlasticType} />
                {detectedCondition && !overrideCondition && (
                  <span className="badge badge-status-listed">{qualityLabel(detectedCondition)}</span>
                )}
                {overrideCondition && (
                  <span className="badge badge-status-listed">{qualityLabel(overrideCondition)}</span>
                )}
              </div>

              <div className="field">
                <label htmlFor="listing-title">{t('scanner.batchTitle')}</label>
                <input
                  id="listing-title"
                  type="text"
                  placeholder={t('scanner.batchTitlePlaceholder')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="field-row">
                <div className="field">
                  <label htmlFor="weight-kg">{t('scanner.manualWeight')}</label>
                  <input
                    id="weight-kg"
                    type="number"
                    min="0.05"
                    max="50000"
                    step="0.05"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="pickup-mode">{t('scanner.preferredHandoff')}</label>
                  <select id="pickup-mode" value={pickupMode} onChange={(e) => setPickupMode(e.target.value)}>
                    {PICKUP_MODES.map((m) => (
                      <option key={m} value={m}>{pickupLabel(m)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label htmlFor="listing-location">{t('scanner.locationLabel')}</label>
                <input
                  id="listing-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="listing-notes">{t('scanner.notesLabel')}</label>
                <textarea
                  id="listing-notes"
                  rows="2"
                  placeholder={t('scanner.notesPlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <details>
                <summary className="text-xs text-muted" style={{ cursor: 'pointer' }}>
                  {t('scanner.optionalAdjustToggle')}
                </summary>
                <div className="field-row mt-1">
                  <div className="field">
                    <label htmlFor="plastic-type">{t('scanner.plasticCategory')}</label>
                    <select
                      id="plastic-type"
                      value={effectivePlasticType}
                      onChange={(e) => setOverridePlasticType(e.target.value)}
                    >
                      {PLASTIC_TYPES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="quality-grade">{t('scanner.visibleCondition')}</label>
                    <select
                      id="quality-grade"
                      value={effectiveCondition}
                      onChange={(e) => setOverrideCondition(e.target.value)}
                    >
                      {QUALITY_GRADES.map((g) => (
                        <option key={g} value={g}>{qualityLabel(g)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </details>

              <div className="row-wrap">
                <button type="submit" className="btn btn-emerald" disabled={submitting} style={{ flex: 1 }}>
                  <CheckCircle2 size={17} />
                  {submitting ? t('scanner.generatingQr') : t('scanner.listBtn')}
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleSaveOffline}>
                  <CloudOff size={16} /> {t('scanner.saveOfflineBtn')}
                </button>
              </div>
              <p className="helper-text" style={{ margin: 0 }}>
                {t('scanner.listingAs')} <strong>{activeUser?.name || t('scanner.selectUser')}</strong>. {t('scanner.finalPayoutNote')}
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
