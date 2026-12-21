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
import { api } from '../api.js';
import { compressImage } from '../utils/imageCompress.js';
import { computeFileHash } from '../utils/imageHash.js';
import { saveOfflineDraft } from '../utils/offlineQueue.js';
import { PlasticBadge } from '../components/StatusBadge.jsx';
import { useLanguage } from '../i18n/LanguageContext.jsx';

const PLASTIC_TYPES = ['PET', 'HDPE', 'PP', 'LDPE', 'PVC', 'PS', 'OTHER'];
const QUALITY_GRADES = ['Clean', 'Slightly Soiled', 'Crushed / Mixed', 'Heavily Contaminated'];
const PICKUP_MODES = ['Collector Pickup', 'Buyer Pickup', 'Seller Drop-off'];

export default function Scanner({ activeUser, isOnline, showToast, onDraftSaved }) {
  const { t, qualityLabel, pickupLabel } = useLanguage();
  const navigate = useNavigate();
  const [selectedFile, setSelectedFile] = useState(null);
  const [originalFileHash, setOriginalFileHash] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [compressionInfo, setCompressionInfo] = useState(null);
  const [hint, setHint] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [scanUncertain, setScanUncertain] = useState(false);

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

  useEffect(() => {
    if (!isOnline || scanUncertain) return;
    const timer = setTimeout(() => {
      api.estimate({
        plastic_type: plasticType,
        quality_grade: qualityGrade,
      })
        .then((res) => {
          setEstimate(res?.value_estimate || null);
          setRecommendations(res?.circular_recommendations || null);
          setSmartMatches(Array.isArray(res?.smart_matches) ? res.smart_matches : []);
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [plasticType, qualityGrade, isOnline, scanUncertain]);

  const handleFileChange = async (e) => {
    const raw = e.target.files?.[0];
    if (!raw) return;
    const [fileHash, compressed] = await Promise.all([
      computeFileHash(raw),
      compressImage(raw),
    ]);
    setOriginalFileHash(fileHash);
    setSelectedFile(compressed.file);
    setCompressionInfo(compressed);
    setPreviewUrl(URL.createObjectURL(compressed.file));
    setScanResult(null);
    setScanUncertain(false);
  };

  const handleRunScan = async () => {
    if (!selectedFile) {
      showToast(t('scanner.selectPhotoErr'), 'error');
      return;
    }
    if (!isOnline) {
      showToast(t('scanner.offlineScanErr'), 'error');
      return;
    }
    setScanning(true);
    try {
      const numericWeight = Number(weightKg);
      const res = await api.scanImage(
        selectedFile,
        Number.isFinite(numericWeight) && numericWeight > 0 ? numericWeight : undefined,
        hint,
        originalFileHash
      );
      const isUncertain = Boolean(res.is_uncertain) || String(res.plastic_type || '').toUpperCase() === 'UNCERTAIN';
      setScanResult(res);
      setScanUncertain(isUncertain);

      if (isUncertain) {
        setEstimate(null);
        setRecommendations(null);
        setSmartMatches([]);
        if (res.quality_grade && QUALITY_GRADES.includes(res.quality_grade)) {
          setQualityGrade(res.quality_grade);
        }
        showToast(t('scanner.uncertainToast'), 'info');
      } else {
        setPlasticType(res.plastic_type);
        if (res.quality_grade && QUALITY_GRADES.includes(res.quality_grade)) {
          setQualityGrade(res.quality_grade);
        }
        setEstimate(res.value_estimate || null);
        setRecommendations(res.circular_recommendations || null);
        setSmartMatches(Array.isArray(res.smart_matches) ? res.smart_matches : []);
        if (!title.trim()) {
          setTitle(`${res.quality_grade} ${res.plastic_type} Plastic Batch`);
        }
        const labelSuffix = res.is_simulated || res.is_demo_fallback ? ` (${t('scanner.simulatedBadge')})` : '';
        showToast(`${res.plastic_type}${labelSuffix}`, 'success');
      }
    } catch (err) {
      showToast(err.message || 'Scan failed.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveOffline = () => {
    const numericWeight = Number(weightKg);
    if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
      showToast(t('scanner.enterWeightErr'), 'error');
      return;
    }
    saveOfflineDraft({
      seller_id: activeUser?.id || 1,
      title: title.trim() || `${qualityGrade} ${plasticType} Plastic Batch`,
      plastic_type: plasticType,
      quality_grade: qualityGrade,
      weight_kg: numericWeight,
      location: location.trim() || 'Kakinada, AP',
      pickup_mode: pickupMode,
      notes: notes.trim(),
      ai_confidence: scanResult?.confidence || 0,
      ai_source: scanResult?.ai_source || 'offline-draft',
      ai_summary: scanResult?.summary || '',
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
        title: title.trim() || `${qualityGrade} ${plasticType} Plastic Batch`,
        plastic_type: plasticType,
        quality_grade: qualityGrade,
        weight_kg: numericWeight,
        location: location.trim(),
        notes: notes.trim(),
        pickup_mode: pickupMode,
        ai_confidence: scanResult?.confidence || 0,
        ai_source: scanResult?.ai_source || 'manual-entry',
        ai_summary: scanResult?.summary || '',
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
              <span className="badge badge-status-listed">{t('scanner.lowBandwidth')}</span>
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

            <div className="field mt-2">
              <label htmlFor="scan-hint">{t('scanner.hintLabel')}</label>
              <input
                id="scan-hint"
                type="text"
                placeholder={t('scanner.hintPlaceholder')}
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
                {scanning ? t('scanner.analyzing') : t('scanner.analyzeBtn')}
              </button>
              <label className="btn btn-secondary" htmlFor="plastic-photo-input">
                <Upload size={16} /> {t('scanner.changePhoto')}
              </label>
            </div>

            {scanResult && (() => {
              const isUncertain = Boolean(scanResult.is_uncertain) || String(scanResult.plastic_type || '').toUpperCase() === 'UNCERTAIN';
              const isSimulated = Boolean(scanResult.is_demo_fallback || scanResult.is_simulated);
              const hasRealConfidence = !isSimulated && typeof scanResult.confidence === 'number' && scanResult.confidence > 0;

              return (
                <div className={`card mt-2 ${isUncertain || isSimulated ? 'card-amber' : 'card-emerald'}`}>
                  <div className="row-between mb-1" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div className="row-wrap">
                      <PlasticBadge type={isUncertain ? 'UNCERTAIN' : scanResult.plastic_type} />
                      {isSimulated && (
                        <span className="badge" style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #f59e0b' }}>
                          {t('scanner.simulatedBadge')}
                        </span>
                      )}
                      {hasRealConfidence && (
                        <span className="badge badge-status-verified">
                          {scanResult.confidence}% {t('scanner.estConfidence')}
                        </span>
                      )}
                    </div>
                    {!isUncertain && (
                      <span className="text-xs fw-700">{qualityLabel(scanResult.quality_grade)}</span>
                    )}
                  </div>
                  <p className="text-sm" style={{ margin: '0.35rem 0' }}>{scanResult.summary}</p>
                  {Array.isArray(scanResult.detected_items) && scanResult.detected_items.length > 0 && (
                    <p className="text-xs text-muted" style={{ margin: '0.25rem 0 0' }}>
                      <strong>{t('scanner.detectedCues')}</strong> {scanResult.detected_items.join(', ')}
                    </p>
                  )}
                  <p className="text-xs" style={{ margin: '0.45rem 0 0', opacity: 0.85 }}>
                    {t('scanner.engine')} <strong>{scanResult.ai_source_label}</strong>
                    {scanResult.cached ? ` • ${t('scanner.cachedResult')}` : ''}
                  </p>
                </div>
              );
            })()}
          </div>

          {smartMatches.length > 0 && (
            <div className="card">
              <div className="row-between mb-1">
                <h3>{t('scanner.smartMatching')} ({plasticType})</h3>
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
          <form className="card form-grid" onSubmit={handleCreateListing}>
            <h3>{t('scanner.step2Title')}</h3>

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
                <label htmlFor="plastic-type">{t('scanner.plasticCategory')}</label>
                <select
                  id="plastic-type"
                  value={plasticType}
                  onChange={(e) => {
                    setPlasticType(e.target.value);
                    setScanUncertain(false);
                  }}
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
                  value={qualityGrade}
                  onChange={(e) => {
                    setQualityGrade(e.target.value);
                    setScanUncertain(false);
                  }}
                >
                  {QUALITY_GRADES.map((g) => (
                    <option key={g} value={g}>{qualityLabel(g)}</option>
                  ))}
                </select>
              </div>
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

            {scanUncertain ? (
              <div className="card card-amber" style={{ padding: '0.9rem 1rem' }}>
                <div className="stack-sm" style={{ gap: '0.2rem' }}>
                  <span className="text-xs fw-700" style={{ color: '#92400e' }}>
                    {t('scanner.uncertainTitle')}
                  </span>
                  <span className="text-xs text-muted">
                    {t('scanner.uncertainRateNote')}
                  </span>
                </div>
              </div>
            ) : estimate && (() => {
              const ratePerKg = Number(estimate.estimated_rate_per_kg);
              const formattedRate = Number.isFinite(ratePerKg)
                ? Number(ratePerKg.toFixed(2)).toString()
                : '—';

              return (
                <div className="card card-emerald" style={{ padding: '0.9rem 1rem' }}>
                  <div className="stack-sm" style={{ gap: '0.2rem' }}>
                    <span className="text-xs fw-700" style={{ color: '#065f46' }}>
                      {t('scanner.estMarketRate')}
                    </span>
                    <div className="text-sm fw-700" style={{ color: '#064e3b' }}>
                      {estimate.plastic_type} • {qualityLabel(estimate.quality_grade)}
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
        </div>
      </div>
    </div>
  );
}
