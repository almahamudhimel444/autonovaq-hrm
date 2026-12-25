'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, useToast } from '@/components/ui';

export default function DailyReportsPage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const [user, setUser] = useState(null);
  const [rows, setRows] = useState([]);
  const [board, setBoard] = useState({ rows: [] });
  const [month, setMonth] = useState(today.slice(0, 7));
  const [content, setContent] = useState('');
  const [hours, setHours] = useState('8');
  const [rating, setRating] = useState(null);
  const [stars, setStars] = useState(5);
  const [note, setNote] = useState('');
  const isEmployee = user?.role === 'employee';

  async function load() {
    try {
      const [r, b] = await Promise.all([api('/daily-reports?month=' + month), api('/daily-reports/leaderboard?month=' + month)]);
      setRows(r); setBoard(b);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { const u = getUser(); setUser(u); }, []);
  useEffect(() => { if (user) load(); }, [user, month]);

  async function submit(e) {
    e.preventDefault();
    try { await api('/daily-reports', { method: 'POST', body: { content, hours: Number(hours) } }); setContent(''); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function submitRating(e) {
    e.preventDefault();
    try { await api(`/daily-reports/${rating.id}/rate`, { method: 'POST', body: { stars: Number(stars), note } }); setRating(null); setNote(''); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={isEmployee ? t('myDailyReports') : t('dailyReports')} actions={<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px' }} />} />
      {isEmployee && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>{t('submitReport')}</h3>
          <form onSubmit={submit}>
            <div className="field"><label>{t('reportContent')}</label><textarea rows={3} required value={content} onChange={(e) => setContent(e.target.value)} /></div>
            <div className="field" style={{ maxWidth: 160 }}><label>{t('hoursWorked')}</label><input type="number" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} /></div>
            <button className="btn primary small">{t('submitReport')}</button>
          </form>
        </div>
      )}
      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card table-wrap">
          <h3 style={{ marginBottom: 10 }}>{t('dailyReports')}</h3>
          <table>
            <thead><tr><th>{t('date')}</th>{!isEmployee && <th>{t('employee')}</th>}<th>{t('reportContent')}</th><th>{t('avgStars')}</th><th>{t('myRating')}</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.date}</td>
                  {!isEmployee && <td><b>{r.employee_name}</b></td>}
                  <td><div className="tiny">{r.content}</div><div className="tiny muted">{fmtNum(r.hours)}h</div></td>
                  <td>{r.avg_stars ? <span className="badge b-amber">★ {fmtNum(r.avg_stars)} ({r.rating_count})</span> : <span className="tiny muted">—</span>}</td>
                  <td>{r.my_rating ? <span className="badge b-green">★ {r.my_rating}</span> : <span className="tiny muted">—</span>}</td>
                  <td>{r.my_rating == null && <button className="btn small" onClick={() => { setRating(r); setStars(5); setNote(''); }}>{t('rateReport')}</button>}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h3>{t('leaderboard')}</h3>
          <p className="sub">{board.month}</p>
          {board.rows.length === 0 ? <div className="empty">{t('noData')}</div> : board.rows.map((r, i) => (
            <div key={r.employee_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <span><b>#{i + 1}</b> {r.employee_name}</span>
              <span><span className="badge b-amber">★ {fmtNum(r.avg_stars)}</span> <span className="tiny muted">({r.ratings})</span></span>
            </div>
          ))}
        </div>
      </div>
      {rating && (
        <Modal title={t('rateReport')} onClose={() => setRating(null)} footer={<><button className="btn" onClick={() => setRating(null)}>{t('cancel')}</button><button className="btn primary" form="rateForm">{t('save')}</button></>}>
          <form id="rateForm" onSubmit={submitRating}>
            <div className="tiny muted" style={{ marginBottom: 8 }}><b>{rating.employee_name}</b> · {rating.date}<br />{rating.content}</div>
            <div className="field"><label>{t('stars')} (1-5)</label>
              <select value={stars} onChange={(e) => setStars(e.target.value)}>{[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{'★'.repeat(s)}</option>)}</select>
            </div>
            <div className="field"><label>{t('note')}</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
          </form>
        </Modal>
      )}
    </>
  );
}
