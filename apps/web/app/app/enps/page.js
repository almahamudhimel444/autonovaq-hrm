'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

export default function EnpsPage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const [depts, setDepts] = useState([]);
  const [float, setFloat] = useState(0);
  const [score, setScore] = useState(8);
  const [sent, setSent] = useState(false);
  const [res, setRes] = useState(null);
  const [empDept, setEmpDept] = useState('');

  async function load() {
    try { setRes(await api('/enps/result')); } catch (e) { toast(e.message, true); }
  }
  useEffect(() => {
    load(); api('/departments').then(setDepts).catch(() => {});
    api('/me/profile').then((p) => setEmpDept(p.department_id || '')).catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    try { await api('/enps/respond', { method: 'POST', body: { score: Number(score), department_id: empDept || null } }); setSent(true); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('enps')} />
      <div className="grid cols2">
        <div className="card">
          <h3>{t('enpsTitle')}</h3>
          <p className="sub">{t('anonymousNote')}</p>
          {sent ? <div className="badge b-green">{t('done')} ✓</div> : (
            <form onSubmit={submit}>
              <div className="field"><label>{t('enpsQuestion')}</label>
                <select value={score} onChange={(e) => setScore(e.target.value)}>{Array.from({ length: 11 }, (_, i) => i).map((n) => <option key={n} value={n}>{n}</option>)}</select>
              </div>
              <button className="btn primary small">{t('enpsSubmit')}</button>
            </form>
          )}
        </div>
        <div className="card">
          <h3>{t('enpsResult')} · {res?.month || ''}</h3>
          <div className="row3" style={{ marginTop: 10 }}>
            <div><div className="tiny muted">{t('enpsScore')}</div><div style={{ fontSize: 26, fontWeight: 800 }}>{res?.enps != null ? fmtNum(res.enps) : '—'}</div></div>
            <div><div className="tiny muted">{t('enpsAvg')}</div><div style={{ fontSize: 26, fontWeight: 800 }}>{res?.average != null ? fmtNum(res.average) : '—'}</div></div>
            <div><div className="tiny muted">{t('responses')}</div><div style={{ fontSize: 26, fontWeight: 800 }}>{fmtNum(res?.response_count)}</div></div>
          </div>
          {res?.by_department?.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="tiny muted" style={{ marginBottom: 6 }}>{t('byDepartment')}</div>
              {res.by_department.map((d) => (
                <div key={d.department_name} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
                  <span>{d.department_name}</span><span><b>{fmtNum(d.average)}</b> <span className="tiny muted">({d.count})</span></span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
