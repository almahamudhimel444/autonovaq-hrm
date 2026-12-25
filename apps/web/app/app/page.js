'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge } from '@/components/ui';

function AdminDashboard() {
  const { t, fmtNum, fmtMoney } = useT();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/dashboard').then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="empty">{err}</div>;
  if (!d) return <div className="empty">...</div>;
  const maxTrend = Math.max(1, ...d.trend.map((x) => Number(x.present || 0) + Number(x.leave || 0) + Number(x.absent || 0)));
  return (
    <>
      <PageHead title={t('dashboard')} subtitle={`${d.today} · ${t('month')} ${d.month}`} />
      <div className="grid kpis" style={{ marginBottom: 14 }}>
        <div className="card kpi"><div className="ic ic-green">👥</div><div><div className="num">{fmtNum(d.employees.total)}</div><div className="lbl">{t('kpiEmployees')}</div></div></div>
        <div className="card kpi"><div className="ic ic-blue">📍</div><div><div className="num">{fmtNum(d.todayAttendance.present)}</div><div className="lbl">{t('kpiPresentToday')}</div><div className="tiny muted">{t('leave')}: {fmtNum(d.todayAttendance.leave)} · {t('late')}: {fmtNum(d.todayAttendance.late)}</div></div></div>
        <div className="card kpi"><div className="ic ic-amber">✅</div><div><div className="num">{fmtNum(d.pendingApprovals)}</div><div className="lbl">{t('kpiPending')}</div></div></div>
        <div className="card kpi"><div className="ic ic-violet">🎁</div><div><div className="num">{d.payroll ? fmtMoney(d.payroll.totalNet) : '—'}</div><div className="lbl">{t('kpiPayroll')} {d.payroll ? `· ${d.payroll.month}` : ''}</div>{d.payroll && <div className="tiny"><StatusBadge status={d.payroll.status} /></div>}</div></div>
      </div>
      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('attendanceTrend')}</h3>
          <p className="sub">{t('present')} / {t('leave')} / {t('absent')}</p>
          {d.trend.length === 0 ? <div className="empty">{t('noData')}</div> : (
            <div className="chart">
              {d.trend.map((x) => (
                <div className="col" key={x.date} title={`${x.date}: ${x.present} present`}>
                  <div className="barv" style={{ height: `${(Number(x.present || 0) / maxTrend) * 100}%` }} />
                  <div className="lab">{x.date.slice(5)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h3>{t('headcount')}</h3>
          <p className="sub">{t('employees')}</p>
          {d.headcount.length === 0 ? <div className="empty">{t('noData')}</div> : d.headcount.map((h) => (
            <div key={h.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 14 }}>
              <span>{h.name}</span><b>{fmtNum(h.count)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="grid cols2">
        <div className="card">
          <h3>{t('recentNotices')}</h3>
          <p className="sub">{t('notices')}</p>
          {d.notices.length === 0 ? <div className="empty">{t('noData')}</div> : d.notices.map((n) => (
            <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'center' }}>
              {n.important ? <span className="badge b-red">{t('important')}</span> : null}
              <span>{n.title}</span>
            </div>
          ))}
          <div style={{ marginTop: 12 }}><Link href="/app/notices" className="btn small">{t('view')}</Link></div>
        </div>
        <div className="card">
          <h3>{t('quickActions')}</h3>
          <p className="sub">{t('celebrationsThisMonth')}: <b>{fmtNum(d.celebrations)}</b></p>
          <div className="pill-row">
            <Link href="/app/employees" className="btn small">{t('addEmployee')}</Link>
            <Link href="/app/payroll" className="btn small">{t('payroll')}</Link>
            <Link href="/app/approvals" className="btn small">{t('approvalsInbox')} ({fmtNum(d.pendingApprovals)})</Link>
            <Link href="/app/reports" className="btn small">{t('reports')}</Link>
            <Link href="/app/bonuses" className="btn small">{t('bonuses')}</Link>
          </div>
        </div>
      </div>
    </>
  );
}

function EmployeeHome() {
  const { t, fmtMoney, fmtNum } = useT();
  const [today, setToday] = useState(null);
  const [balances, setBalances] = useState([]);
  const [reports, setReports] = useState([]);
  const [notices, setNotices] = useState([]);
  const [content, setContent] = useState('');
  const [hours, setHours] = useState('8');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [td, bal, rep, nt] = await Promise.all([
        api('/attendance/today'), api('/leave/balances'), api('/daily-reports'), api('/notices'),
      ]);
      setToday(td); setBalances(bal); setReports(rep); setNotices(nt.slice(0, 3));
    } catch (e) { setMsg(e.message); }
  }
  useEffect(() => { load(); }, []);

  async function checkIn(wfh) {
    setBusy(true); setMsg('');
    try {
      let lat = null, lng = null;
      if (navigator.geolocation) {
        await new Promise((res) => navigator.geolocation.getCurrentPosition(
          (p) => { lat = p.coords.latitude; lng = p.coords.longitude; res(); },
          () => res(), { timeout: 3000 }
        ));
      }
      await api('/attendance/check-in', { method: 'POST', body: { method: 'gps', lat, lng, wfh } });
      await load();
      setMsg(t('checkIn') + ' ✓');
    } catch (e) { setMsg(e.message); }
    finally { setBusy(false); }
  }
  async function checkOut() {
    setBusy(true); setMsg('');
    try { await api('/attendance/check-out', { method: 'POST', body: {} }); await load(); setMsg(t('checkOut') + ' ✓'); }
    catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function submitReport(e) {
    e.preventDefault(); setMsg('');
    try { await api('/daily-reports', { method: 'POST', body: { content, hours: Number(hours) } }); setContent(''); await load(); setMsg(t('saved')); }
    catch (e) { setMsg(e.message); }
  }

  const att = today?.attendance;
  const todayStr = today?.date || '';
  const todayReport = reports.find((r) => r.date === todayStr);

  return (
    <>
      <PageHead title={t('dashboard')} subtitle={todayStr} />
      {msg && <div className="badge b-blue" style={{ marginBottom: 12, display: 'inline-block', padding: '6px 12px', borderRadius: 8 }}>{msg}</div>}
      <div className="grid cols2e" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('todayAttendance')}</h3>
          <p className="sub">{today?.shift ? `${today.shift.name} · ${today.shift.start_time}–${today.shift.end_time}` : ''}</p>
          {att ? (
            <div className="pill-row" style={{ alignItems: 'center' }}>
              <StatusBadge status={att.status} />
              <span className="tiny muted">{t('checkIn')}: {att.check_in ? new Date(att.check_in).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' }) : '—'}</span>
              <span className="tiny muted">{t('checkOut')}: {att.check_out ? new Date(att.check_out).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit' }) : '—'}</span>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>{t('noData')}</p>}
          <div className="pill-row" style={{ marginTop: 14 }}>
            {!att?.check_in && <button className="btn primary" disabled={busy} onClick={() => checkIn(false)}>{t('checkIn')}</button>}
            {!att?.check_in && <button className="btn" disabled={busy} onClick={() => checkIn(true)}>{t('workFromHome')}</button>}
            {att?.check_in && !att?.check_out && <button className="btn primary" disabled={busy} onClick={checkOut}>{t('checkOut')}</button>}
          </div>
        </div>
        <div className="card">
          <h3>{t('balance')}</h3>
          <p className="sub">{t('leave')}</p>
          {balances.length === 0 ? <div className="empty">{t('noData')}</div> : balances.map((b) => (
            <div key={b.leave_type_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
              <span>{b.leave_type_name}</span>
              <span className="muted">{fmtNum(b.remaining)} / {fmtNum(b.allocated)}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid cols2e" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('submitReport')}</h3>
          <p className="sub">{t('dailyReports')}</p>
          <form onSubmit={submitReport}>
            <div className="field">
              <label>{t('reportContent')}</label>
              <textarea rows={4} required value={content} onChange={(e) => setContent(e.target.value)} placeholder="..." />
            </div>
            <div className="field" style={{ maxWidth: 160 }}>
              <label>{t('hoursWorked')}</label>
              <input type="number" min="0" max="24" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
            <button className="btn primary">{t('submitReport')}</button>
            {todayReport && <div className="tiny muted" style={{ marginTop: 8 }}>{todayReport.content}</div>}
          </form>
        </div>
        <div className="card">
          <h3>{t('recentNotices')}</h3>
          <p className="sub">{t('notices')}</p>
          {notices.length === 0 ? <div className="empty">{t('noData')}</div> : notices.map((n) => (
            <div key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              {n.important ? <span className="badge b-red" style={{ marginRight: 6 }}>{t('important')}</span> : null}
              <b style={{ fontSize: 14 }}>{n.title}</b>
              <div className="tiny muted">{n.body}</div>
            </div>
          ))}
          <div style={{ marginTop: 10 }}><Link href="/app/notices" className="btn small">{t('view')}</Link></div>
        </div>
      </div>
    </>
  );
}

export default function AppHome() {
  const [user, setUser] = useState(null);
  useEffect(() => { setUser(getUser()); }, []);
  if (!user) return <div className="empty">...</div>;
  return user.role === 'employee' ? <EmployeeHome /> : <AdminDashboard />;
}
