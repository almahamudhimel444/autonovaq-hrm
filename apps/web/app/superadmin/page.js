'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, getUser, clearSession, getToken } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

export default function SuperadminPage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [plans, setPlans] = useState([]);

  async function load() {
    try {
      const [s, c, p] = await Promise.all([api('/platform/stats'), api('/platform/companies'), api('/platform/plans')]);
      setStats(s); setCompanies(c); setPlans(p);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => {
    const u = getUser();
    if (!getToken() || u?.role !== 'superadmin') { router.replace('/login'); return; }
    load();
  }, []);

  async function toggle(c) {
    try { await api('/platform/companies/' + c.id, { method: 'PATCH', body: { status: c.status === 'active' ? 'suspended' : 'active' } }); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '26px 20px' }}>
      <PageHead title={t('superadmin')} actions={<button className="btn" onClick={() => { clearSession(); router.replace('/login'); }}>{t('logout')}</button>} />
      {stats && (
        <div className="grid kpis" style={{ marginBottom: 16 }}>
          <div className="card kpi"><div className="ic ic-green">🏢</div><div><div className="num">{fmtNum(stats.companies)}</div><div className="lbl">{t('companies')}</div></div></div>
          <div className="card kpi"><div className="ic ic-blue">👤</div><div><div className="num">{fmtNum(stats.users)}</div><div className="lbl">{t('users')}</div></div></div>
          <div className="card kpi"><div className="ic ic-amber">👥</div><div><div className="num">{fmtNum(stats.employees)}</div><div className="lbl">{t('employees')}</div></div></div>
          <div className="card kpi"><div className="ic ic-violet">📦</div><div><div className="num">{fmtNum(stats.plans)}</div><div className="lbl">{t('plans')}</div></div></div>
        </div>
      )}
      <div className="card table-wrap" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 10 }}>{t('companies')}</h3>
        <table>
          <thead><tr><th>{t('orgName')}</th><th>{t('plan')}</th><th>{t('employees')}</th><th>{t('users')}</th><th>{t('status')}</th><th></th></tr></thead>
          <tbody>
            {companies.map((c) => (
              <tr key={c.id}>
                <td><b>{c.name}</b><div className="tiny muted">{c.slug}</div></td>
                <td>{c.plan_name || '-'} <span className="tiny muted">({fmtNum((c.price_minor || 0) / 100)}৳)</span></td>
                <td>{fmtNum(c.employees)}</td><td>{fmtNum(c.users)}</td><td><StatusBadge status={c.status === 'active' ? 'Active' : 'Inactive'} /></td>
                <td><button className="btn small" onClick={() => toggle(c)}>{c.status === 'active' ? t('suspend') : t('activate')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card table-wrap">
        <h3 style={{ marginBottom: 10 }}>{t('plans')}</h3>
        <table>
          <thead><tr><th>{t('plan')}</th><th>{t('price')}</th><th>{t('maxEmployees')}</th></tr></thead>
          <tbody>{plans.map((p) => <tr key={p.id}><td><b>{p.name_en}</b> <span className="tiny muted">{p.code}</span></td><td>{fmtNum(p.price_minor / 100)}</td><td>{p.max_employees}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
