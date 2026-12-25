'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, useToast } from '@/components/ui';

export default function PerformancePage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ employee_id: '', period: '', targets: '', kpis: '', score: '', feedback: '' });

  async function load() { try { const [p, e] = await Promise.all([api('/performance'), api('/employees')]); setRows(p); setEmps(e); } catch (e) { toast(e.message, true); } }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    try {
      await api('/performance', { method: 'POST', body: { ...form, employee_id: Number(form.employee_id), score: form.score === '' ? null : Number(form.score), kpis: form.kpis ? form.kpis.split(',').map((x) => x.trim()) : [] } });
      setShow(false); setForm({ employee_id: '', period: '', targets: '', kpis: '', score: '', feedback: '' }); toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('performance')} actions={<button className="btn primary" onClick={() => setShow(true)}>+ {t('addReview')}</button>} />
      <div className="grid cols2e">
        {rows.map((r) => (
          <div className="card" key={r.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <b>{r.employee_name}</b><span className="badge b-blue">{r.period}</span>
            </div>
            <div style={{ marginTop: 8 }}><span className="tiny muted">{t('score')}:</span> <b>{r.score != null ? fmtNum(r.score) : '—'}</b></div>
            {r.targets && <div className="tiny" style={{ marginTop: 6 }}><span className="muted">{t('targets')}:</span> {r.targets}</div>}
            {r.feedback && <div className="tiny" style={{ marginTop: 4 }}><span className="muted">{t('feedback')}:</span> {r.feedback}</div>}
          </div>
        ))}
        {rows.length === 0 && <div className="card empty">{t('noData')}</div>}
      </div>
      {show && (
        <Modal title={t('addReview')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="perfForm">{t('save')}</button></>}>
          <form id="perfForm" onSubmit={create}>
            <div className="row2">
              <div className="field"><label>{t('employee')}</label><select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
              <div className="field"><label>{t('period')}</label><input required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} placeholder="2026-Q4" /></div>
            </div>
            <div className="field"><label>{t('targets')}</label><input value={form.targets} onChange={(e) => setForm({ ...form, targets: e.target.value })} /></div>
            <div className="row2">
              <div className="field"><label>{t('kpis')}</label><input value={form.kpis} onChange={(e) => setForm({ ...form, kpis: e.target.value })} /></div>
              <div className="field"><label>{t('score')}</label><input type="number" min="0" max="100" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('feedback')}</label><textarea rows={3} value={form.feedback} onChange={(e) => setForm({ ...form, feedback: e.target.value })} /></div>
          </form>
        </Modal>
      )}
    </>
  );
}
