'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setSession } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function LoginPage() {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email, password } });
      setSession(res.token, res.user);
      router.push(res.user.role === 'superadmin' ? '/superadmin' : '/app');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <Link href="/" className="land-brand" style={{ fontSize: 15 }}>
            <span className="brand-mark" style={{ width: 34, height: 34, fontSize: 15 }}>S</span>
            {t('appName')}
          </Link>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
          </div>
        </div>
        <h1>{t('authLoginTitle')}</h1>
        <p className="sub">{t('authLoginSub')}</p>
        {err && <div className="badge b-red" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{err}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label>{t('email')}</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="saikat@autonovaq.com" />
          </div>
          <div className="field">
            <label>{t('password')}</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" />
          </div>
          <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
            {busy ? '...' : t('signIn')}
          </button>
        </form>
        <div className="auth-note">
          <b>{t('demoAccounts')}:</b><br />
          saikat@autonovaq.com / ceo123 (CEO)<br />
          shahadat@autonovaq.com / admin123 (CTO)<br />
          rokknuzzaman@autonovaq.com / admin123 (CMO)<br />
          rasel@autonovaq.com / emp123 (Employee)<br />
          superadmin@autonovaq.com / super123 (Super Admin)
        </div>
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          {t('noAccount')} <Link href="/register" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('register')}</Link>
        </p>
      </div>
    </div>
  );
}
