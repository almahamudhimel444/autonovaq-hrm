'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';

export default function ResetPasswordPage() {
  const { t } = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('email')) setEmail(p.get('email'));
    if (p.get('code')) setCode(p.get('code'));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setMsg('');
    if (password !== confirm) { setErr(t('passwordMismatch')); return; }
    setBusy(true);
    try {
      await api('/auth/reset', { method: 'POST', body: { email, code, password } });
      setMsg(t('resetDone'));
      setTimeout(() => router.push('/login'), 1200);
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
        <h1>{t('resetTitle')}</h1>
        <p className="sub">{t('resetSub')}</p>
        {err && <div className="badge b-red" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{err}</div>}
        {msg && <div className="badge b-green" style={{ marginBottom: 12, display: 'block', padding: '8px 12px', borderRadius: 8 }}>{msg}</div>}
        <form onSubmit={submit}>
          <div className="field"><label>{t('email')}</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="field"><label>{t('resetCode')}</label><input required value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} /></div>
          <div className="field"><label>{t('newPassword')}</label><input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="field"><label>{t('confirmPassword')}</label><input type="password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>{busy ? '...' : t('resetPassword')}</button>
        </form>
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          <Link href="/forgot-password" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('sendCodeAgain')}</Link> · <Link href="/login" style={{ color: 'var(--teal)', fontWeight: 600 }}>{t('login')}</Link>
        </p>
      </div>
    </div>
  );
}
