'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

function OrgPanel({ t, toast }) {
  const [tab, setTab] = useState('branches');
  const conf = {
    branches: { path: '/branches', label: 'branches', add: 'addBranch', fields: [['name', 'orgName'], ['address', 'address']] },
    departments: { path: '/departments', label: 'departments', add: 'addDept', fields: [['name', 'orgName']] },
    designations: { path: '/designations', label: 'designations', add: 'addDesig', fields: [['name', 'orgName']] },
    shifts: { path: '/shifts', label: 'shifts', add: 'addShift', fields: [['name', 'orgName'], ['start_time', 'startTime'], ['end_time', 'endTime'], ['grace_minutes', 'graceMinutes'], ['weekly_off_days', 'weeklyOff']] },
    'leave-types': { path: '/leave-types', label: 'leaveTypes', add: 'addLeaveType', fields: [['name', 'orgName'], ['annual_quota', 'annualQuota'], ['paid', 'paidLeave']] },
  };
  const c = conf[tab];
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({});
  async function load() { setRows(await api(c.path)); }
  useEffect(() => { load(); setForm({}); }, [tab]);
  async function add(e) {
    e.preventDefault();
    try { await api(c.path, { method: 'POST', body: form }); setForm({}); toast(t('saved')); load(); } catch (e) { toast(e.message, true); }
  }
  async function del(id) { if (!confirm(t('confirmDelete'))) return; await api(`${c.path}/${id}`, { method: 'DELETE' }); load(); }

  return (
    <>
      <div className="tabs">
        {Object.keys(conf).map((k) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(conf[k].label)}</button>)}
      </div>
      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr>{c.fields.map(([k, lbl]) => <th key={k}>{t(lbl)}</th>)}<th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>{c.fields.map(([k]) => <td key={k}>{typeof r[k] === 'boolean' ? (r[k] ? '✓' : '-') : (r[k] ?? '-')}</td>)}<td><button className="btn small reject" onClick={() => del(r.id)}>{t('delete')}</button></td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={c.fields.length + 1} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>{t(c.add)}</h3>
        <form onSubmit={add} className="row3" style={{ marginTop: 10 }}>
          {c.fields.map(([k, lbl]) => (
            <div className="field" key={k}>
              <label>{t(lbl)}</label>
              <input required={k === 'name' || k === 'start_time' || k === 'end_time'} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'flex-end' }}><button className="btn primary small">{t('add')}</button></div>
        </form>
      </div>
    </>
  );
}

function PayrollSettings({ t, toast }) {
  const [p, setP] = useState({ taxSlabs: [], pfEmployeeRate: 0, pfCompanyRate: 0, gratuityMonths: 0, overtimeRateMinor: 0, lateDeductionMinor: 0, absentDeductionMode: 'daily' });
  const [budget, setBudget] = useState(0);
  useEffect(() => {
    api('/settings').then((s) => {
      if (s.payroll) setP({ ...p, ...s.payroll });
      setBudget((s.bonusBudget?.allocatedMinor || 0) / 100);
    });
  }, []);
  const setP2 = (k) => (e) => setP({ ...p, [k]: e.target.value });
  function setSlab(i, k, v) { const s = [...(p.taxSlabs || [])]; s[i] = { ...s[i], [k]: v === '' ? null : Number(v) }; setP({ ...p, taxSlabs: s }); }
  function removeSlab(i) { setP({ ...p, taxSlabs: p.taxSlabs.filter((_, idx) => idx !== i) }); }
  async function save() {
    try {
      await api('/settings/payroll', { method: 'PUT', body: {
        taxSlabs: (p.taxSlabs || []).map((s) => ({ upTo: s.upTo === null || s.upTo === '' ? null : Number(s.upTo), rate: Number(s.rate || 0) })),
        pfEmployeeRate: Number(p.pfEmployeeRate || 0), pfCompanyRate: Number(p.pfCompanyRate || 0),
        gratuityMonths: Number(p.gratuityMonths || 0), overtimeRateMinor: Math.round(Number(p.overtimeRateMinor || 0) * 100),
        lateDeductionMinor: Math.round(Number(p.lateDeductionMinor || 0) * 100), absentDeductionMode: p.absentDeductionMode || 'daily',
      } });
      await api('/settings/bonusBudget', { method: 'PUT', body: { allocatedMinor: Math.round(Number(budget || 0) * 100) } });
      toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }
  return (
    <div className="grid cols2e">
      <div className="card">
        <h3>{t('taxSlabs')}</h3>
        <p className="sub">0 = off</p>
        {(p.taxSlabs || []).map((s, i) => (
          <div className="row3" key={i} style={{ alignItems: 'end', marginBottom: 8 }}>
            <div className="field" style={{ marginBottom: 0 }}><label>{t('upTo')}</label><input type="number" value={s.upTo ?? ''} onChange={(e) => setSlab(i, 'upTo', e.target.value)} placeholder="∞" /></div>
            <div className="field" style={{ marginBottom: 0 }}><label>{t('rate')}</label><input type="number" value={s.rate ?? ''} onChange={(e) => setSlab(i, 'rate', e.target.value)} /></div>
            <div><button className="btn small reject" type="button" onClick={() => removeSlab(i)}>{t('delete')}</button></div>
          </div>
        ))}
        <button className="btn small" type="button" onClick={() => setP({ ...p, taxSlabs: [...(p.taxSlabs || []), { upTo: null, rate: 0 }] })}>+ {t('addSlab')}</button>
      </div>
      <div className="card">
        <div className="row2">
          <div className="field"><label>{t('pfEmployeeRate')}</label><input type="number" value={p.pfEmployeeRate} onChange={setP2('pfEmployeeRate')} /></div>
          <div className="field"><label>{t('pfCompanyRate')}</label><input type="number" value={p.pfCompanyRate} onChange={setP2('pfCompanyRate')} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>{t('gratuityMonths')}</label><input type="number" value={p.gratuityMonths} onChange={setP2('gratuityMonths')} /></div>
          <div className="field"><label>{t('overtimeRate')}</label><input type="number" value={p.overtimeRateMinor} onChange={setP2('overtimeRateMinor')} /></div>
        </div>
        <div className="row2">
          <div className="field"><label>{t('lateDeduction')}</label><input type="number" value={p.lateDeductionMinor} onChange={setP2('lateDeductionMinor')} /></div>
          <div className="field"><label>{t('absentMode')}</label>
            <select value={p.absentDeductionMode} onChange={setP2('absentDeductionMode')}>
              <option value="daily">{t('absentDaily')}</option><option value="none">{t('absentOff')}</option>
            </select>
          </div>
        </div>
        <div className="field"><label>{t('bonusBudgetAllocated')}</label><input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} /></div>
        <button className="btn primary" onClick={save}>{t('saveSettings')}</button>
      </div>
    </div>
  );
}

function BackupPanel({ t, toast }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  async function download() {
    try {
      const data = await api('/system/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `shunno-hrm-backup-${data.company?.slug || 'company'}.json`;
      a.click();
      toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }
  async function restoreFile(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!confirm(t('restoreConfirm'))) return;
    setBusy(true); setResult(null);
    try {
      const data = JSON.parse(await f.text());
      const res = await api('/system/restore', { method: 'POST', body: { data, confirm: true } });
      setResult(res);
      toast(t('restoreDone'));
    } catch (err) { toast(err.message, true); }
    finally { setBusy(false); }
  }
  return (
    <div className="card" style={{ maxWidth: 620 }}>
      <h3>{t('backupTitle')}</h3>
      <p className="sub">{t('backupNote')}</p>
      <div className="pill-row" style={{ marginTop: 10, alignItems: 'center' }}>
        <button className="btn primary" onClick={download} disabled={busy}>{t('downloadBackup')}</button>
        <label className="btn" style={{ cursor: 'pointer' }}>
          {busy ? '...' : t('restoreBackup')}
          <input type="file" accept="application/json,.json" onChange={restoreFile} style={{ display: 'none' }} />
        </label>
      </div>
      {result && (
        <div style={{ marginTop: 12 }}>
          <div className="badge b-green">{t('restoreDone')}</div>
          <div className="tiny muted" style={{ marginTop: 6 }}>
            {Object.entries(result.restored || {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}
          </div>
        </div>
      )}
    </div>
  );
}

function OutboxPanel({ t, toast }) {
  const [rows, setRows] = useState([]);
  useEffect(() => { api('/outbox').then(setRows).catch((e) => toast(e.message, true)); }, []);
  return (
    <div className="card table-wrap">
      <h3>{t('messageOutbox')}</h3>
      <p className="sub">{t('outboxNote')}</p>
      <table style={{ marginTop: 10 }}>
        <thead><tr><th>{t('date')}</th><th>{t('channel')}</th><th>{t('to')}</th><th>{t('subject')}</th><th>{t('message')}</th><th>{t('status')}</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="mono tiny">{r.created_at?.slice(0, 19).replace('T', ' ')}</td>
              <td><span className="badge b-blue">{r.channel}</span></td>
              <td className="tiny">{r.to_addr}</td>
              <td className="tiny">{r.subject || '-'}</td>
              <td className="tiny muted">{String(r.body || '').slice(0, 90)}</td>
              <td><span className="badge b-amber">{r.status}</span></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export default function SettingsPage() {
  const { t } = useT();
  const toast = useToast();
  const [tab, setTab] = useState('companyProfile');
  const [profile, setProfile] = useState({ name: '', email: '', phone: '', address: '' });
  const [logs, setLogs] = useState([]);
  const [logins, setLogins] = useState([]);

  useEffect(() => {
    api('/settings').then((s) => { if (s.companyProfile) setProfile(s.companyProfile); });
    api('/audit-logs').then(setLogs);
    api('/login-history').then(setLogins);
  }, []);

  async function saveProfile(e) {
    e.preventDefault();
    try { await api('/settings/companyProfile', { method: 'PUT', body: profile }); toast(t('saved')); } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('settings')} />
      <div className="tabs">
        {[['companyProfile', 'companyProfile'], ['org', 'orgSetup'], ['payrollSettings', 'payrollSettings'], ['backup', 'backupTitle'], ['outbox', 'messageOutbox'], ['auditLogs', 'auditLogs'], ['loginHistory', 'loginHistory']].map(([k, lbl]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(lbl)}</button>
        ))}
      </div>
      {tab === 'companyProfile' && (
        <div className="card" style={{ maxWidth: 560 }}>
          <h3>{t('companyProfile')}</h3>
          <form onSubmit={saveProfile} style={{ marginTop: 12 }}>
            <div className="field"><label>{t('companyName')}</label><input value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
            <div className="row2">
              <div className="field"><label>{t('email')}</label><input value={profile.email || ''} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></div>
              <div className="field"><label>{t('phone')}</label><input value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('address')}</label><input value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></div>
            <button className="btn primary">{t('saveSettings')}</button>
          </form>
        </div>
      )}
      {tab === 'org' && <OrgPanel t={t} toast={toast} />}
      {tab === 'payrollSettings' && <PayrollSettings t={t} toast={toast} />}
      {tab === 'backup' && <BackupPanel t={t} toast={toast} />}
      {tab === 'outbox' && <OutboxPanel t={t} toast={toast} />}
      {tab === 'auditLogs' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>{t('date')}</th><th>{t('employee')}</th><th>{t('type')}</th><th>{t('details')}</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}><td className="mono tiny">{l.created_at?.slice(0, 19).replace('T', ' ')}</td><td>{l.user_name || '-'}</td><td><span className="badge b-blue">{l.action}</span></td><td className="tiny muted">{l.entity} {l.entity_id} · {String(l.detail || '').slice(0, 120)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'loginHistory' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>{t('email')}</th><th>{t('date')}</th></tr></thead>
            <tbody>{logins.map((l) => <tr key={l.id}><td>{l.email}</td><td className="mono tiny">{l.at?.slice(0, 19).replace('T', ' ')}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
