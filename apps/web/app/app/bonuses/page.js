'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

export default function BonusesPage() {
  const { t, fmtMoney } = useT();
  const toast = useToast();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [list, setList] = useState([]);
  const [summary, setSummary] = useState(null);
  const [emps, setEmps] = useState([]);
  const [board, setBoard] = useState([]);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    mode: 'single', kind: 'regular', employee_id: '', employee_ids: [],
    month: today.slice(0, 7), calc_type: 'fixed', value: '', reason: '',
  });

  async function load() {
    try {
      const [l, s, e, b] = await Promise.all([
        api('/bonuses'), api('/bonuses/summary?month=' + month), api('/employees'),
        api('/daily-reports/leaderboard?month=' + month),
      ]);
      setList(l); setSummary(s); setEmps(e.filter((x) => ['Active', 'Inactive'].includes(x.status))); setBoard(b.rows || []);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, [month]);

  function openModal(kind, mode) {
    setForm({ mode, kind, employee_id: '', employee_ids: [], month, calc_type: 'fixed', value: '', reason: '' });
    setShow(true);
  }
  function toggleEmp(id) {
    setForm((f) => ({
      ...f,
      employee_ids: f.employee_ids.includes(id) ? f.employee_ids.filter((x) => x !== id) : [...f.employee_ids, id],
    }));
  }
  function toggleAll() {
    setForm((f) => ({
      ...f,
      employee_ids: f.employee_ids.length === emps.length ? [] : emps.map((e) => e.id),
    }));
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    const payload = {
      month: form.month, kind: form.kind, calc_type: form.calc_type, reason: form.reason,
      amount: form.calc_type === 'fixed' ? form.value : undefined,
      percent: form.calc_type === 'percent' ? Number(form.value) : undefined,
    };
    try {
      if (form.mode === 'bulk') {
        const res = await api('/bonuses/bulk', { method: 'POST', body: { ...payload, employee_ids: form.employee_ids.map(Number) } });
        if (res.skipped?.length) toast(`${t('saved')}: ${res.count}, skipped ${res.skipped.length}`, true);
        else toast(t('saved'));
      } else {
        await api('/bonuses', { method: 'POST', body: { ...payload, employee_id: Number(form.employee_id) } });
        toast(t('saved'));
      }
      setShow(false); load();
    } catch (err) { toast(err.message, true); }
    finally { setBusy(false); }
  }
  async function decide(b, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'bonus', id: b.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  const selectedEmp = form.mode === 'single' ? emps.find((e) => String(e.id) === String(form.employee_id)) : null;
  const percentPreview = form.calc_type === 'percent' && selectedEmp && Number(form.value) > 0
    ? Math.round(Number(selectedEmp.basic_salary_minor || 0) * Number(form.value) / 100) : null;

  return (
    <>
      <PageHead title={t('bonuses')} actions={<>
        <button className="btn" onClick={() => openModal('regular', 'bulk')}>+ {t('bulkBonus')}</button>
        <button className="btn" onClick={() => openModal('eid', 'single')}>+ {t('eidBonus')}</button>
        <button className="btn primary" onClick={() => openModal('regular', 'single')}>+ {t('awardBonus')}</button>
      </>} />
      <div className="grid kpis" style={{ marginBottom: 14 }}>
        <div className="card kpi"><div className="ic ic-green">🎁</div><div><div className="num">{fmtMoney(summary?.allocated_minor)}</div><div className="lbl">{t('budgetAllocated')}</div></div></div>
        <div className="card kpi"><div className="ic ic-amber">📤</div><div><div className="num">{fmtMoney(summary?.spent_minor)}</div><div className="lbl">{t('budgetSpent')}</div></div></div>
        <div className="card kpi"><div className="ic ic-blue">💼</div><div><div className="num">{fmtMoney(summary?.remaining_minor)}</div><div className="lbl">{t('budgetRemaining')}</div></div></div>
        <div className="card kpi"><div className="ic ic-violet">⏳</div><div><div className="num">{fmtMoney(summary?.pending_minor)}</div><div className="lbl">{t('pending')}</div></div></div>
      </div>
      <div className="toolbar">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        <span className="tiny muted">{t('budgetMonth')}</span>
      </div>
      <div className="grid cols2">
        <div className="card table-wrap">
          <h3 style={{ marginBottom: 10 }}>{t('bonusesTitle')}</h3>
          <table>
            <thead><tr><th>{t('employee')}</th><th>{t('month')}</th><th>{t('bonusKind')}</th><th className="right">{t('amount')}</th><th>{t('reason')}</th><th>{t('status')}</th><th></th></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.employee_name}</b></td><td className="mono">{b.month}</td>
                  <td><span className={`badge ${b.kind === 'eid' ? 'b-violet' : 'b-blue'}`}>{b.kind === 'eid' ? t('eidBonus') : t('regularBonus')}</span></td>
                  <td className="right mono">
                    {fmtMoney(b.amount_minor)}
                    {b.calc_type === 'percent' && <div className="tiny muted">{b.percent}%</div>}
                  </td>
                  <td className="tiny muted">{b.reason || ''}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>{b.status === 'Pending' && (
                    <div className="pill-row">
                      <button className="btn small approve" onClick={() => decide(b, 'Approved')}>{t('approve')}</button>
                      <button className="btn small reject" onClick={() => decide(b, 'Rejected')}>{t('reject')}</button>
                    </div>
                  )}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={7} className="empty">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>{t('leaderboard')}</h3>
          <p className="sub">{month}</p>
          {board.length === 0 ? <div className="empty">{t('noData')}</div> : board.map((r, i) => (
            <div key={r.employee_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
              <span><b>#{i + 1}</b> {r.employee_name}</span>
              <span><span className="badge b-amber">★ {r.avg_stars}</span></span>
            </div>
          ))}
        </div>
      </div>
      {show && (
        <Modal title={`${form.kind === 'eid' ? t('eidBonus') : t('regularBonus')} · ${form.mode === 'bulk' ? t('bulkBonus') : t('awardBonus')}`} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="bonusForm" disabled={busy}>{busy ? '...' : t('save')}</button></>}>
          <form id="bonusForm" onSubmit={create}>
            <div className="row2">
              <div className="field"><label>{t('bonusKind')}</label>
                <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  <option value="regular">{t('regularBonus')}</option>
                  <option value="eid">{t('eidBonus')}</option>
                </select>
              </div>
              <div className="field"><label>{t('month')}</label><input type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} /></div>
            </div>
            {form.mode === 'single' ? (
              <div className="field"><label>{t('employee')} *</label>
                <select required value={form.employee_id} onChange={(e) => {
                  const v = e.target.value;
                  // "All employees" switches to bulk mode with everyone selected.
                  if (v === '__all__') setForm({ ...form, mode: 'bulk', employee_id: '', employee_ids: emps.map((x) => x.id) });
                  else setForm({ ...form, employee_id: v });
                }}>
                  <option value="">-</option>
                  <option value="__all__">👥 {t('allEmployees')} ({emps.length}) — {t('bulkBonus')}</option>
                  {emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code}) · {t('basic')} {fmtMoney(e.basic_salary_minor)}</option>)}
                </select>
                <div className="tiny muted" style={{ marginTop: 4 }}>{t('bonusAllHint')}</div>
              </div>
            ) : (
              <div className="field">
                <label>{t('selectEmployees')} * — {form.employee_ids.length}/{emps.length}</label>
                <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: '8px 10px' }}>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, padding: '4px 0', borderBottom: '1px solid var(--line)', marginBottom: 4 }}>
                    <input type="checkbox" style={{ width: 'auto' }} checked={emps.length > 0 && form.employee_ids.length === emps.length} onChange={toggleAll} />
                    {t('selectAll')} ({emps.length})
                  </label>
                  {emps.map((e) => (
                    <label key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400, padding: '4px 0' }}>
                      <input type="checkbox" style={{ width: 'auto' }} checked={form.employee_ids.includes(e.id)} onChange={() => toggleEmp(e.id)} />
                      <span style={{ flex: 1 }}>{e.name} <span className="tiny muted">({e.code})</span></span>
                      <span className="tiny muted">{t('basic')} {fmtMoney(e.basic_salary_minor)}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="row2">
              <div className="field"><label>{t('bonusKind')} — {t('amount')}</label>
                <select value={form.calc_type} onChange={(e) => setForm({ ...form, calc_type: e.target.value })}>
                  <option value="fixed">{t('fixedBonus')}</option>
                  <option value="percent">{t('percentBonus')}</option>
                </select>
              </div>
              <div className="field">
                <label>{form.calc_type === 'percent' ? t('percent') : `${t('amount')} (৳)`} *</label>
                <input type="number" step="0.01" min="0.01" max={form.calc_type === 'percent' ? 100 : undefined} required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
              </div>
            </div>
            {form.calc_type === 'percent' && (
              <div className="tiny muted" style={{ marginTop: -6, marginBottom: 10 }}>
                {t('bonusCalc')}{percentPreview != null ? ` → ${fmtMoney(percentPreview)}` : ''}
              </div>
            )}
            <div className="field"><label>{t('bonusReason')}</label><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          </form>
        </Modal>
      )}
    </>
  );
}
