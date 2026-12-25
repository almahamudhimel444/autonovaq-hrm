'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

function todayISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function EmployeeAttendance() {
  const { t, fmtTime, fmtNum } = useT();
  const toast = useToast();
  const today = todayISO();
  const [td, setTd] = useState(null);
  const [mine, setMine] = useState([]);
  const [corr, setCorr] = useState([]);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [inOffice, setInOffice] = useState(false);
  const [cf, setCf] = useState({ date: today, requested_check_in: '', requested_check_out: '', reason: '' });

  async function load() {
    try {
      const [a, b, c] = await Promise.all([api('/attendance/today'), api('/attendance/mine?month=' + month), api('/attendance/corrections')]);
      setTd(a); setMine(b); setCorr(c);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, [month]);

  async function checkIn(wfh) {
    try {
      let lat = null, lng = null;
      if (navigator.geolocation) {
        await new Promise((res) => navigator.geolocation.getCurrentPosition(
          (p) => { lat = p.coords.latitude; lng = p.coords.longitude; res(); }, () => res(), { timeout: 3000 }));
      }
      await api('/attendance/check-in', { method: 'POST', body: { method: 'gps', lat, lng, wfh, in_office_confirmed: inOffice } });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }
  async function checkOut() {
    try { await api('/attendance/check-out', { method: 'POST', body: {} }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function requestCorrection(e) {
    e.preventDefault();
    try { await api('/attendance/corrections', { method: 'POST', body: cf }); setCf({ date: today, requested_check_in: '', requested_check_out: '', reason: '' }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  const att = td?.attendance;
  return (
    <>
      <PageHead title={t('myAttendance')} subtitle={today} />
      <div className="grid cols2e" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('todayAttendance')}</h3>
          <p className="sub">{td?.shift ? `${td.shift.name} · ${td.shift.start_time}–${td.shift.end_time}` : ''}</p>
          {att ? (
            <div className="pill-row">
              <StatusBadge status={att.status} />
              <span className="tiny muted">{t('checkIn')}: {fmtTime(att.check_in)}</span>
              <span className="tiny muted">{t('checkOut')}: {fmtTime(att.check_out)}</span>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>{t('noData')}</p>}
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, fontSize: 13.5 }}>
            <input type="checkbox" checked={inOffice} onChange={(e) => setInOffice(e.target.checked)} style={{ width: 'auto' }} />
            {t('inOfficeConfirm')}
          </label>
          <div className="pill-row" style={{ marginTop: 12 }}>
            {!att?.check_in && <button className="btn primary" onClick={() => checkIn(false)}>{t('checkIn')}</button>}
            {!att?.check_in && <button className="btn" onClick={() => checkIn(true)}>{t('workFromHome')}</button>}
            {att?.check_in && !att?.check_out && <button className="btn primary" onClick={checkOut}>{t('checkOut')}</button>}
          </div>
        </div>
        <div className="card">
          <h3>{t('correctionRequest')}</h3>
          <form onSubmit={requestCorrection}>
            <div className="row2">
              <div className="field"><label>{t('date')}</label><input type="date" required value={cf.date} onChange={(e) => setCf({ ...cf, date: e.target.value })} /></div>
              <div className="field"><label>{t('newStatus')}</label><input value={cf.requested_check_in} onChange={(e) => setCf({ ...cf, requested_check_in: e.target.value })} placeholder={t('checkIn')} /></div>
            </div>
            <div className="field"><label>{t('reasonLabel')}</label><input required value={cf.reason} onChange={(e) => setCf({ ...cf, reason: e.target.value })} /></div>
            <button className="btn primary small">{t('requestCorrection')}</button>
          </form>
        </div>
      </div>
      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <div className="toolbar" style={{ marginBottom: 10 }}>
          <h3 style={{ fontSize: 16 }}>{t('attendanceList')}</h3>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ marginLeft: 'auto' }} />
        </div>
        <table>
          <thead><tr><th>{t('date')}</th><th>{t('status')}</th><th>{t('checkIn')}</th><th>{t('checkOut')}</th><th>{t('lateMin')}</th><th>{t('method')}</th></tr></thead>
          <tbody>
            {mine.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.date}</td><td><StatusBadge status={r.status} /></td>
                <td>{fmtTime(r.check_in)}</td><td>{fmtTime(r.check_out)}</td>
                <td>{fmtNum(r.late_minutes)}</td><td className="tiny muted">{r.method}</td>
              </tr>
            ))}
            {mine.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3>{t('correctionRequest')}</h3>
        {corr.length === 0 ? <div className="empty">{t('noData')}</div> : corr.map((c) => (
          <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
            <span>{c.date} · {c.reason}</span><StatusBadge status={c.status} />
          </div>
        ))}
      </div>
    </>
  );
}

function AdminAttendance() {
  const { t, fmtTime, fmtNum } = useT();
  const toast = useToast();
  const [date, setDate] = useState(todayISO());
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [corr, setCorr] = useState([]);
  const [mf, setMf] = useState({ employee_id: '', date: todayISO(), check_in: '09:00', check_out: '18:00', status: 'Present', note: '' });

  async function load() {
    try {
      const [a, e, c] = await Promise.all([
        api('/attendance?date=' + date), api('/employees?status=Active'), api('/attendance/corrections'),
      ]);
      setRows(a); setEmps(e); setCorr(c.filter((x) => x.status === 'Pending'));
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, [date]);

  async function saveManual(e) {
    e.preventDefault();
    const ci = mf.check_in ? `${mf.date}T${mf.check_in}:00+06:00` : null;
    const co = mf.check_out ? `${mf.date}T${mf.check_out}:00+06:00` : null;
    try {
      await api('/attendance/manual', { method: 'POST', body: { ...mf, employee_id: Number(mf.employee_id), check_in: ci, check_out: co } });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }
  async function decide(c, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'attendance_correction', id: c.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('attendance')} subtitle={date} actions={<input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px' }} />} />
      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr><th>{t('employee')}</th><th>{t('date')}</th><th>{t('status')}</th><th>{t('checkIn')}</th><th>{t('checkOut')}</th><th>{t('lateMin')}</th><th>{t('method')}</th><th>{t('note')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><b>{r.employee_name}</b> <span className="tiny muted">{r.employee_code}</span></td>
                <td className="mono">{r.date}</td><td><StatusBadge status={r.status} /></td>
                <td>{fmtTime(r.check_in)}</td><td>{fmtTime(r.check_out)}</td><td>{fmtNum(r.late_minutes)}</td>
                <td className="tiny muted">{r.method}</td><td className="tiny muted">{r.note || ''}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid cols2e">
        <div className="card">
          <h3>{t('manualEntry')}</h3>
          <form onSubmit={saveManual}>
            <div className="field"><label>{t('employee')}</label>
              <select required value={mf.employee_id} onChange={(e) => setMf({ ...mf, employee_id: e.target.value })}>
                <option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
              </select>
            </div>
            <div className="row2">
              <div className="field"><label>{t('date')}</label><input type="date" required value={mf.date} onChange={(e) => setMf({ ...mf, date: e.target.value })} /></div>
              <div className="field"><label>{t('status')}</label>
                <select value={mf.status} onChange={(e) => setMf({ ...mf, status: e.target.value })}>
                  {['Present', 'Absent', 'Leave', 'WFH', 'Half-day'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div className="field"><label>{t('checkIn')}</label><input type="time" value={mf.check_in} onChange={(e) => setMf({ ...mf, check_in: e.target.value })} /></div>
              <div className="field"><label>{t('checkOut')}</label><input type="time" value={mf.check_out} onChange={(e) => setMf({ ...mf, check_out: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('noteOpt')}</label><input value={mf.note} onChange={(e) => setMf({ ...mf, note: e.target.value })} /></div>
            <button className="btn primary small">{t('save')}</button>
          </form>
        </div>
        <div className="card">
          <h3>{t('correctionRequest')} ({corr.length})</h3>
          {corr.length === 0 ? <div className="empty">{t('noData')}</div> : corr.map((c) => (
            <div key={c.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b>{c.employee_name}</b> · {c.date}</div>
              <div className="tiny muted">{c.requested_check_in || '-'} → {c.requested_check_out || '-'} · {c.reason}</div>
              <div className="pill-row" style={{ marginTop: 6 }}>
                <button className="btn small approve" onClick={() => decide(c, 'Approved')}>{t('approve')}</button>
                <button className="btn small reject" onClick={() => decide(c, 'Rejected')}>{t('reject')}</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default function AttendancePage() {
  const [user, setUser] = useState(null);
  useEffect(() => { setUser(getUser()); }, []);
  if (!user) return <div className="empty">...</div>;
  return user.role === 'employee' ? <EmployeeAttendance /> : <AdminAttendance />;
}
