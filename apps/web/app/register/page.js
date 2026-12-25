'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, setSession } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function RegisterPage() {
  const { t, lang, setLang } = useT();
  const router = useRouter();
  const [form, setForm] = useState({ companyName: '', name: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const res = await api('/auth/register', { method: 'POST', body: form });
      setSession(res.token, res.user);
      router.push('/app');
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
        <h1>{t('authRegisterTitle')}</h1>
        <p className="sub">{t('authRegisterSub')}</p>
        {err && <div className="badge b-red" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{err}</div>}
        <form onSubmit={submit}>
          <div className="field">
            <label>{t('companyName')}</label>
            <input required value={form.companyName} onChange={set('companyName')} placeholder="Example Ltd" />
          </div>
          <div className="row2">
            <div className="field">
              <label>{t('name')}</label>
              <input required value={form.name} onChange={set('name')} placeholder="Your name" />
            </div>
            <div className="field">
              <label>{t('phone')}</label>
              <input value={form.phone} onChange={set('phone')} placeholder="017..." />
            </div>
          </div>
          <div className="field">
            <label>{t('email')}</label>
            <input type="email" required value={form.email} onChange={set('email')} placeholder="you@company.com" />
          </div>
          <div className="field">
            <label>{t('password')}</label>
            <input type="password" required minLength={6} value={form.password} onChange={set('password')} placeholder="At least 6 characters" />
          </div>
          <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
            {busy ? '...' : t('createAccount')}
          </button>
        </form>
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          {t('haveAccount')} <Link href="/login" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('login')}</Link>
        </p>
      </div>
    </div>
  );
}
