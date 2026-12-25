'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

export default function RecognitionPage() {
  const { t } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [board, setBoard] = useState([]);
  const [emps, setEmps] = useState([]);
  const [me, setMe] = useState(null);
  const [form, setForm] = useState({ to_employee_id: '', points: 10, reason: '', from_employee_id: '' });

  async function load() {
    try {
      const [r, b, e, mp] = await Promise.all([
        api('/recognitions'), api('/recognitions/leaderboard'), api('/employees'),
        api('/me/profile').catch(() => null),
      ]);
      setRows(r); setBoard(b); setEmps(e); setMe(mp);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, []);

  async function give(e) {
    e.preventDefault();
    try {
      await api('/recognitions', {
        method: 'POST',
        body: {
          to_employee_id: Number(form.to_employee_id),
          points: Number(form.points),
          reason: form.reason,
          from_employee_id: me ? undefined : (Number(form.from_employee_id) || undefined),
        },
      });
      setForm({ to_employee_id: '', points: 10, reason: '', from_employee_id: '' });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('recognition')} />
      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('giveRecognition')}</h3>
          <form onSubmit={give} style={{ marginTop: 10 }}>
            <div className="row2">
              <div className="field"><label>{t('to')}</label><select required value={form.to_employee_id} onChange={(e) => setForm({ ...form, to_employee_id: e.target.value })}><option value="">-</option>{emps.filter((e) => !me || e.id !== me.id).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
              <div className="field"><label>{t('points')}</label><input type="number" min="1" value={form.points} onChange={(e) => setForm({ ...form, points: e.target.value })} /></div>
            </div>
            {me ? (
              <div className="field"><label>{t('from')}</label><input value={`${me.name} (${t('self')})`} disabled /></div>
            ) : (
              <div className="field"><label>{t('from')} ({t('employee')})</label><select required value={form.from_employee_id} onChange={(e) => setForm({ ...form, from_employee_id: e.target.value })}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
            )}
            <div className="field"><label>{t('reason')}</label><input required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
            <button className="btn primary small">{t('recognise')}</button>
          </form>
        </div>
        <div className="card">
          <h3>{t('leaderboardR')}</h3>
          {board.length === 0 ? <div className="empty">{t('noData')}</div> : board.map((r, i) => (
            <div key={r.employee_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <span><b>#{i + 1}</b> {r.employee_name}</span><span className="badge b-violet">{r.points} pts</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>{t('date')}</th><th>{t('from')}</th><th>{t('to')}</th><th>{t('points')}</th><th>{t('reason')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td className="mono">{r.created_at?.slice(0, 10)}</td><td>{r.from_name}</td><td><b>{r.to_name}</b></td><td>{r.points}</td><td className="tiny muted">{r.reason}</td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
