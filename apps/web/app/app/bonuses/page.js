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
  const [form, setForm] = useState({ employee_id: '', amount: '', reason: '', month });

  async function load() {
    try {
      const [l, s, e, b] = await Promise.all([
        api('/bonuses'), api('/bonuses/summary?month=' + month), api('/employees?status=Active'),
        api('/daily-reports/leaderboard?month=' + month),
      ]);
      setList(l); setSummary(s); setEmps(e); setBoard(b.rows || []);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, [month]);

  async function create(e) {
    e.preventDefault();
    try { await api('/bonuses', { method: 'POST', body: { ...form, employee_id: Number(form.employee_id) } }); setShow(false); setForm({ employee_id: '', amount: '', reason: '', month }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function decide(b, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'bonus', id: b.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('bonuses')} actions={<button className="btn primary" onClick={() => { setForm({ ...form, month }); setShow(true); }}>+ {t('awardBonus')}</button>} />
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
            <thead><tr><th>{t('employee')}</th><th>{t('month')}</th><th className="right">{t('amount')}</th><th>{t('reason')}</th><th>{t('status')}</th><th></th></tr></thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.employee_name}</b></td><td className="mono">{b.month}</td>
                  <td className="right mono">{fmtMoney(b.amount_minor)}</td><td className="tiny muted">{b.reason || ''}</td>
                  <td><StatusBadge status={b.status} /></td>
                  <td>{b.status === 'Pending' && (
                    <div className="pill-row">
                      <button className="btn small approve" onClick={() => decide(b, 'Approved')}>{t('approve')}</button>
                      <button className="btn small reject" onClick={() => decide(b, 'Rejected')}>{t('reject')}</button>
                    </div>
                  )}</td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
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
        <Modal title={t('awardBonus')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="bonusForm">{t('save')}</button></>}>
          <form id="bonusForm" onSubmit={create}>
            <div className="field"><label>{t('employee')}</label>
              <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                <option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
              </select>
            </div>
            <div className="row2">
              <div className="field"><label>{t('amount')} (৳)</label><input type="number" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
              <div className="field"><label>{t('month')}</label><input type="month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('bonusReason')}</label><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
          </form>
        </Modal>
      )}
    </>
  );
}
