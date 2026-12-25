'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

function todayISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
}

function isoToTime(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  } catch { return ''; }
}

function toIso(date, hhmm) {
  if (!hhmm) return null;
  return `${date}T${hhmm.length === 5 ? hhmm + ':00' : hhmm}+06:00`;
}

function rowClass(r) {
  if (r.status === 'Absent') return 'att-absent';
  if (r.status === 'Present') return Number(r.late_minutes) > 0 ? 'att-late' : 'att-ok';
  if (r.status === 'Leave') return 'att-leave';
  return '';
}

function AttState({ r, t }) {
  if (r.status === 'Present') {
    return Number(r.late_minutes) > 0
      ? <span className="badge b-amber">{t('late')} · {r.late_minutes}m</span>
      : <span className="badge b-green">{t('onTime')}</span>;
  }
  return <StatusBadge status={r.status} />;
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
  const [cf, setCf] = useState({ date: today, requested_check_in: '', requested_check_out: '', requested_status: 'Present', reason: '' });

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
    try {
      await api('/attendance/corrections', {
        method: 'POST',
        body: {
          date: cf.date,
          requested_check_in: toIso(cf.date, cf.requested_check_in),
          requested_check_out: toIso(cf.date, cf.requested_check_out),
          requested_status: cf.requested_status,
          reason: cf.reason,
        },
      });
      setCf({ date: today, requested_check_in: '', requested_check_out: '', requested_status: 'Present', reason: '' });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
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
            <div className="pill-row" style={{ alignItems: 'center' }}>
              <AttState r={att} t={t} />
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
          <p className="sub">{t('requestCorrection')}</p>
          <form onSubmit={requestCorrection}>
            <div className="row2">
              <div className="field"><label>{t('date')}</label><input type="date" required value={cf.date} onChange={(e) => setCf({ ...cf, date: e.target.value })} /></div>
              <div className="field"><label>{t('newStatus')}</label>
                <select value={cf.requested_status} onChange={(e) => setCf({ ...cf, requested_status: e.target.value })}>
                  {['Present', 'Absent', 'Half-day', 'WFH', 'Leave'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div className="field"><label>{t('requestedCheckIn')} ({t('optional')})</label><input type="time" value={cf.requested_check_in} onChange={(e) => setCf({ ...cf, requested_check_in: e.target.value })} /></div>
              <div className="field"><label>{t('requestedCheckOut')} ({t('optional')})</label><input type="time" value={cf.requested_check_out} onChange={(e) => setCf({ ...cf, requested_check_out: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('reasonLabel')} *</label><input required value={cf.reason} onChange={(e) => setCf({ ...cf, reason: e.target.value })} /></div>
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
              <tr key={r.id} className={rowClass(r)}>
                <td className="mono">{r.date}</td><td><AttState r={r} t={t} /></td>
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
          <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
            <span>{c.date} · {c.requested_status || ''} {c.requested_check_in ? `· ${fmtTime(c.requested_check_in)}` : ''}{c.requested_check_out ? ` → ${fmtTime(c.requested_check_out)}` : ''} · {c.reason}</span>
            <StatusBadge status={c.status} />
          </div>
        ))}
      </div>
    </>
  );
}

const DEFAULT_MANUAL = () => ({ employee_id: '', date: todayISO(), check_in: '09:00', check_out: '18:00', status: 'Present', note: '' });

function AdminAttendance() {
  const { t, fmtTime, fmtNum } = useT();
  const toast = useToast();
  const [view, setView] = useState('day');
  const [date, setDate] = useState(todayISO());
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [corr, setCorr] = useState([]);
  const [fEmp, setFEmp] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [mf, setMf] = useState(DEFAULT_MANUAL);

  async function load() {
    try {
      const q = view === 'day' ? 'date=' + date : 'month=' + month;
      const [a, e, c] = await Promise.all([api('/attendance?' + q), api('/employees?status=Active'), api('/attendance/corrections')]);
      setRows(a); setEmps(e); setCorr(c.filter((x) => x.status === 'Pending'));
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, [view, date, month]);

  function matchStatus(r, f) {
    if (!f) return true;
    if (f === 'On time') return r.status === 'Present' && !(Number(r.late_minutes) > 0);
    if (f === 'Late') return Number(r.late_minutes) > 0;
    return r.status === f;
  }
  const visible = rows.filter((r) => (!fEmp || r.employee_id === Number(fEmp)) && matchStatus(r, fStatus));

  async function saveManual(e) {
    e.preventDefault();
    try {
      await api('/attendance/manual', {
        method: 'POST',
        body: {
          ...mf,
          employee_id: Number(mf.employee_id),
          check_in: toIso(mf.date, mf.check_in),
          check_out: toIso(mf.date, mf.check_out),
        },
      });
      toast(t('saved')); setMf(DEFAULT_MANUAL()); load();
    } catch (e) { toast(e.message, true); }
  }
  function editRow(r) {
    setMf({
      employee_id: String(r.employee_id), date: r.date,
      check_in: isoToTime(r.check_in), check_out: isoToTime(r.check_out),
      status: r.status, note: r.note || '',
    });
  }
  async function decide(c, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'attendance_correction', id: c.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('attendance')} subtitle={view === 'day' ? date : month} actions={
        <div className="lang-switch">
          <button className={view === 'day' ? 'on' : ''} onClick={() => setView('day')}>{t('dayView')}</button>
          <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>{t('monthView')}</button>
        </div>
      } />
      <div className="toolbar">
        {view === 'day'
          ? <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          : <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}
        <select value={fEmp} onChange={(e) => setFEmp(e.target.value)}>
          <option value="">{t('allEmployees')}</option>
          {emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
        </select>
        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}>
          <option value="">{t('allStatuses')}</option>
          <option value="On time">{t('onTime')}</option>
          <option value="Late">{t('late')}</option>
          {['Present', 'Absent', 'Leave', 'WFH', 'Half-day'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <span className="tiny muted">{t('clickRowHint')}</span>
      </div>
      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr><th>{t('employee')}</th><th>{t('date')}</th><th>{t('status')}</th><th>{t('checkIn')}</th><th>{t('checkOut')}</th><th>{t('lateMin')}</th><th>{t('method')}</th><th>{t('note')}</th></tr></thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id} className={`clickable ${rowClass(r)}`} onClick={() => editRow(r)}>
                <td><b>{r.employee_name}</b> <span className="tiny muted">{r.employee_code}</span></td>
                <td className="mono">{r.date}</td><td><AttState r={r} t={t} /></td>
                <td>{fmtTime(r.check_in)}</td><td>{fmtTime(r.check_out)}</td><td>{fmtNum(r.late_minutes)}</td>
                <td className="tiny muted">{r.method}</td><td className="tiny muted">{r.note || ''}</td>
              </tr>
            ))}
            {visible.length === 0 && <tr><td colSpan={8} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid cols2e">
        <div className="card">
          <h3>{t('manualEntry')}</h3>
          <p className="sub">{t('addEmployee')} / {t('edit')} · {t('attendance')}</p>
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
            <div className="pill-row">
              <button className="btn primary small">{t('save')}</button>
              <button type="button" className="btn small" onClick={() => setMf(DEFAULT_MANUAL())}>{t('cancel')}</button>
            </div>
          </form>
        </div>
        <div className="card">
          <h3>{t('correctionRequest')} ({corr.length})</h3>
          {corr.length === 0 ? <div className="empty">{t('noData')}</div> : corr.map((c) => (
            <div key={c.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div><b>{c.employee_name}</b> · {c.date} {c.requested_status ? `· ${c.requested_status}` : ''}</div>
              <div className="tiny muted">
                {c.requested_check_in ? `${t('checkIn')}: ${fmtTime(c.requested_check_in)}` : ''} {c.requested_check_out ? `· ${t('checkOut')}: ${fmtTime(c.requested_check_out)}` : ''} · {c.reason}
              </div>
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
