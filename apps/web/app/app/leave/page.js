'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

export default function LeavePage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [types, setTypes] = useState([]);
  const [balances, setBalances] = useState([]);
  const [requests, setRequests] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [emps, setEmps] = useState([]);
  const [me, setMe] = useState(null);
  const [form, setForm] = useState({ leave_type_id: '', from_date: '', to_date: '', pay_type: 'paid', reason: '' });
  const [hf, setHf] = useState({ date: '', name: '' });
  const [ml, setMl] = useState({ employee_id: '', leave_type_id: '', from_date: '', to_date: '', pay_type: 'paid', reason: '' });
  const [busy, setBusy] = useState(false);
  const isAdmin = user && ['company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(user.role);

  async function load() {
    try {
      const [rt, rq, hd, empMe] = await Promise.all([
        api('/leave/types'), api('/leave/requests'), api('/holidays'),
        isAdmin ? Promise.resolve(null) : api('/me/profile').catch(() => null),
      ]);
      setTypes(rt); setRequests(rq); setHolidays(hd); setMe(empMe);
      setBalances(await api('/leave/balances' + (empMe ? `?employeeId=${empMe.id}` : '')));
      if (isAdmin) setEmps(await api('/employees'));
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { const u = getUser(); setUser(u); }, []);
  useEffect(() => { if (user) load(); }, [user]);

  async function apply(e) {
    e.preventDefault();
    try {
      await api('/leave/apply', { method: 'POST', body: { ...form, leave_type_id: Number(form.leave_type_id) } });
      setForm({ leave_type_id: '', from_date: '', to_date: '', pay_type: 'paid', reason: '' });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }
  async function decide(r, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'leave', id: r.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function giveLeave(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/leave/manual', { method: 'POST', body: { ...ml, employee_id: Number(ml.employee_id), leave_type_id: Number(ml.leave_type_id) } });
      setMl({ employee_id: '', leave_type_id: '', from_date: '', to_date: '', pay_type: 'paid', reason: '' });
      toast(t('leaveGranted')); load();
    } catch (e) { toast(e.message, true); }
    finally { setBusy(false); }
  }
  async function addHoliday(e) {
    e.preventDefault();
    try { await api('/holidays', { method: 'POST', body: hf }); setHf({ date: '', name: '' }); load(); toast(t('saved')); }
    catch (e) { toast(e.message, true); }
  }

  if (!user) return <div className="empty">...</div>;
  return (
    <>
      <PageHead title={isAdmin ? t('leave') : t('myLeave')} />
      {!isAdmin && (
        <div className="grid cols2e" style={{ marginBottom: 14 }}>
          <div className="card">
            <h3>{t('balance')}</h3>
            {balances.length === 0 ? <div className="empty">{t('noData')}</div> : balances.map((b) => (
              <div key={b.leave_type_id} style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                  <span>{b.leave_type_name}</span>
                  <span><b>{fmtNum(b.remaining)}</b> / {fmtNum(b.allocated)}</span>
                </div>
                <div className="bar"><i style={{ width: `${b.allocated ? Math.min(100, (b.used / b.allocated) * 100) : 0}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="card">
            <h3>{t('applyLeave')}</h3>
            <form onSubmit={apply}>
              <div className="field"><label>{t('leaveType')}</label>
                <select required value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}>
                  <option value="">-</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
              <div className="row2">
                <div className="field"><label>{t('fromDate')}</label><input type="date" required value={form.from_date} onChange={(e) => setForm({ ...form, from_date: e.target.value })} /></div>
                <div className="field"><label>{t('toDate')}</label><input type="date" required value={form.to_date} onChange={(e) => setForm({ ...form, to_date: e.target.value })} /></div>
              </div>
              <div className="field"><label>{t('payType')}</label>
                <select value={form.pay_type} onChange={(e) => setForm({ ...form, pay_type: e.target.value })}>
                  <option value="paid">{t('paidLeaveOpt')}</option>
                  <option value="unpaid" disabled={!me?.permanent}>{t('unpaidLeaveOpt')}</option>
                </select>
                {!me?.permanent && <div className="tiny muted" style={{ marginTop: 4 }}>{t('permanentOnlyUnpaid')}</div>}
              </div>
              <div className="field"><label>{t('reason')}</label><input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
              <button className="btn primary small">{t('applyLeave')}</button>
            </form>
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>{t('giveLeave')}</h3>
          <p className="sub">{t('manualLeaveNote')}</p>
          <form onSubmit={giveLeave}>
            <div className="row3">
              <div className="field"><label>{t('employee')} *</label>
                <select required value={ml.employee_id} onChange={(e) => setMl({ ...ml, employee_id: e.target.value })}>
                  <option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
                </select>
              </div>
              <div className="field"><label>{t('leaveType')} *</label>
                <select required value={ml.leave_type_id} onChange={(e) => setMl({ ...ml, leave_type_id: e.target.value })}>
                  <option value="">-</option>{types.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
              <div className="field"><label>{t('payType')} *</label>
                <select required value={ml.pay_type} onChange={(e) => setMl({ ...ml, pay_type: e.target.value })}>
                  <option value="paid">{t('paidLeaveOpt')}</option>
                  <option value="unpaid">{t('unpaidLeaveOpt')}</option>
                </select>
              </div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('fromDate')} *</label><input type="date" required value={ml.from_date} onChange={(e) => setMl({ ...ml, from_date: e.target.value })} /></div>
              <div className="field"><label>{t('toDate')} *</label><input type="date" required value={ml.to_date} onChange={(e) => setMl({ ...ml, to_date: e.target.value })} /></div>
              <div className="field"><label>{t('reason')} *</label><input required value={ml.reason} onChange={(e) => setMl({ ...ml, reason: e.target.value })} /></div>
            </div>
            <button className="btn primary" disabled={busy}>{busy ? '...' : t('giveLeave')}</button>
          </form>
        </div>
      )}

      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <h3 style={{ marginBottom: 10 }}>{isAdmin ? t('allRequests') : t('myRequests')}</h3>
        <table>
          <thead><tr><th>{isAdmin ? t('employee') : ''}</th><th>{t('leaveType')}</th><th>{t('payType')}</th><th>{t('fromDate')}</th><th>{t('toDate')}</th><th>{t('days')}</th><th>{t('reason')}</th><th>{t('status')}</th>{isAdmin && <th>{t('actions')}</th>}</tr></thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>{isAdmin ? <><b>{r.employee_name}</b> <span className="tiny muted">{r.employee_code}</span></> : null}</td>
                <td>{r.leave_type_name}</td>
                <td><span className={`badge ${r.pay_type === 'unpaid' ? 'b-amber' : 'b-green'}`}>{r.pay_type === 'unpaid' ? t('unpaid') : t('paid')}</span></td>
                <td className="mono">{r.from_date}</td><td className="mono">{r.to_date}</td>
                <td>{fmtNum(r.days)}</td><td className="tiny muted">{r.reason || ''}</td><td><StatusBadge status={r.status} /></td>
                {isAdmin && (
                  <td>{r.status === 'Pending' && (
                    <div className="pill-row">
                      <button className="btn small approve" onClick={() => decide(r, 'Approved')}>{t('approve')}</button>
                      <button className="btn small reject" onClick={() => decide(r, 'Rejected')}>{t('reject')}</button>
                    </div>
                  )}</td>
                )}
              </tr>
            ))}
            {requests.length === 0 && <tr><td colSpan={9} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>{t('holidays')}</h3>
        <div className="pill-row" style={{ marginTop: 10 }}>
          {holidays.map((h) => <span key={h.id} className="badge b-grey">{h.date} · {h.name}</span>)}
        </div>
        {isAdmin && (
          <form onSubmit={addHoliday} className="row2" style={{ marginTop: 14 }}>
            <div className="field"><label>{t('date')}</label><input type="date" required value={hf.date} onChange={(e) => setHf({ ...hf, date: e.target.value })} /></div>
            <div className="field"><label>{t('name')}</label><input required value={hf.name} onChange={(e) => setHf({ ...hf, name: e.target.value })} /></div>
            <div><button className="btn primary small">{t('addHoliday')}</button></div>
          </form>
        )}
      </div>
    </>
  );
}
