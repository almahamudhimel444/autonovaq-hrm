'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

export default function Landing() {
  const { t, lang, setLang } = useT();
  const { theme, toggleTheme } = useTheme();
  const features = [
    ['👥', 'landF1', 'landF1d', 'ic-green'],
    ['📍', 'landF2', 'landF2d', 'ic-blue'],
    ['💰', 'landF3', 'landF3d', 'ic-amber'],
    ['⭐', 'landF4', 'landF4d', 'ic-violet'],
    ['🚀', 'landF5', 'landF5d', 'ic-green'],
    ['🔒', 'landF6', 'landF6d', 'ic-blue'],
  ];
  return (
    <div className="landing">
      <nav className="land-nav">
        <div className="land-brand">
          <span className="brand-mark">S</span>
          <span>{t('appName')}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="icon-btn" onClick={toggleTheme} title={theme === 'dark' ? t('lightMode') : t('darkMode')}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
          </div>
          <Link href="/login" className="btn small">{t('login')}</Link>
        </div>
      </nav>
      <section className="land-hero">
        <span className="badge b-green" style={{ marginBottom: 14 }}>Shunno HRM · HR Platform</span>
        <h1>{t('landTitle')}</h1>
        <p className="lead">{t('landLead')}</p>
        <div className="land-cta">
          <Link href="/register" className="btn primary">{t('landStart')}</Link>
          <Link href="/login" className="btn">{t('landLogin')}</Link>
        </div>
      </section>
      <section className="land-features">
        {features.map(([ic, k, kd, cls]) => (
          <div className="land-feature" key={k}>
            <div className={`ic ${cls}`}>{ic}</div>
            <h3>{t(k)}</h3>
            <p>{t(kd)}</p>
          </div>
        ))}
      </section>
      <footer style={{ textAlign: 'center', padding: '0 0 40px', color: 'var(--muted)', fontSize: 13 }}>
        © {new Date().getFullYear()} Shunno HRM
      </footer>
    </div>
  );
}
