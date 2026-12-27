'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function ForgotPasswordPage() {
  const { t } = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function requestCode(e) {
    e.preventDefault();
    setErr(''); setMsg(''); setBusy(true);
    try {
      const res = await api('/auth/forgot', { method: 'POST', body: { email } });
      setMsg(res.message || t('resetSent'));
      if (res.devCode) setDevCode(res.devCode);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <Link href="/login" className="land-brand" style={{ fontSize: 15, marginBottom: 14, display: 'inline-flex' }}>
          <span className="brand-mark" style={{ width: 34, height: 34, fontSize: 15 }}>S</span>
          {t('appName')}
        </Link>
        <h1>{t('forgotTitle')}</h1>
        <p className="sub">{t('forgotSub')}</p>
        {err && <div className="badge b-red" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{err}</div>}
        {msg && <div className="badge b-green" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{msg}</div>}
        {devCode && (
          <div style={{ marginBottom: 12, padding: '10px 12px', border: '1px dashed var(--line)', borderRadius: 8 }}>
            <div className="tiny muted">{t('resetDevCode')}</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 800, letterSpacing: 3 }}>{devCode}</div>
            <button className="btn small" type="button" onClick={() => { setCode(devCode); router.push('/reset-password?email=' + encodeURIComponent(email) + '&code=' + devCode); }}>{t('continueReset')}</button>
          </div>
        )}
        <form onSubmit={requestCode}>
          <div className="field">
            <label>{t('email')}</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('emailPlaceholder')} />
          </div>
          <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>{busy ? '...' : t('sendCode')}</button>
        </form>
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          <Link href="/reset-password" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('haveCode')}</Link> · <Link href="/login" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('login')}</Link>
        </p>
      </div>
    </div>
  );
}
