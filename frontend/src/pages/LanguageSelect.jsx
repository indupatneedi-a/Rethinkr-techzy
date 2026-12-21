import React from 'react';
import { ArrowRight, CheckCircle2, Globe2, Sparkles } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.jsx';

export default function LanguageSelect({ userLabel, onSelect }) {
  const { options, setLanguage, activeLanguage } = useLanguage();
  const [selected, setSelected] = React.useState(activeLanguage || 'en');

  const handleConfirm = (code) => {
    const finalCode = code || selected;
    setLanguage(finalCode);
    onSelect?.(finalCode);
  };

  return (
    <div className="auth-page">
      <div className="lang-shell">
        <div className="lang-header">
          <div className="lang-brand">
            <img src="/icon.svg" alt="RETHINKR logo" className="auth-logo" />
            <div>
              <span className="lang-brand-name">RETHINKR</span>
              <span className="lang-brand-sub">Team TechZy • Innovision AP 2026</span>
            </div>
          </div>

          <span className="hero-eyebrow" style={{ marginBottom: '0.6rem' }}>
            <Globe2 size={14} /> Choose Language • భాష • भाषा
          </span>

          <h1>
            Select Your Preferred Language
          </h1>
          <p className="page-subtitle" style={{ margin: '0.35rem auto 0', textAlign: 'center' }}>
            {userLabel ? <>Welcome, <strong>{userLabel}</strong>! </> : null}
            RETHINKR will appear only in your chosen language.
            <br />
            <span className="text-xs text-muted">
              తెలుగు లేదా हिन्दी లేదా English ఎంచుకోండి • अपनी पसंदीदा भाषा चुनें
            </span>
          </p>
        </div>

        <div className="lang-grid" role="radiogroup" aria-label="Preferred language">
          {options.map((opt) => {
            const isSelected = selected === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={`lang-card ${isSelected ? 'selected' : ''}`}
                onClick={() => setSelected(opt.code)}
                onDoubleClick={() => handleConfirm(opt.code)}
              >
                <div className="lang-card-top">
                  <span className="lang-badge">{opt.badge}</span>
                  {isSelected && <CheckCircle2 size={20} color="#0f7a4a" />}
                </div>
                <div className="lang-native">{opt.nativeName}</div>
                <div className="lang-eng">{opt.label}</div>
                <div className="lang-sub">{opt.subtitle}</div>
              </button>
            );
          })}
        </div>

        <div className="lang-footer">
          <button
            type="button"
            className="btn btn-primary lang-continue-btn"
            onClick={() => handleConfirm(selected)}
          >
            <Sparkles size={17} />
            <span>
              {selected === 'te'
                ? 'తెలుగులో కొనసాగండి'
                : selected === 'hi'
                ? 'हिन्दी में जारी रखें'
                : 'Continue in English'}
            </span>
            <ArrowRight size={17} />
          </button>
          <p className="text-xs text-muted" style={{ margin: '0.5rem 0 0' }}>
            You can switch between English, Telugu &amp; Hindi anytime from the top bar.
          </p>
        </div>
      </div>
    </div>
  );
}
