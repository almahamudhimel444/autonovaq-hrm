'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

const EMPTY = { employee_id: '', title: '', provider: '', start_date: '', end_date: '', hours: '', status: 'Planned', certificate_no: '', note: '' };
const STATUSES = ['Planned', 'In Progress', 'Completed', 'Cancelled'];

export default function TrainingsPage() {
  const { t } = useT();
  const toast = useToast();
  const user = getUser();
  const admin = user && ['ceo', 'company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(user.role);
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      setRows(await api('/trainings'));
      if (admin) setEmps(await api('/employees'));
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/trainings', { method: 'POST', body: { ...form, employee_id: Number(form.employee_id), hours: Number(form.hours || 0) } });
      setShow(false); setForm(EMPTY); toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
    finally { setBusy(false); }
  }
  async function setStatus(r, status) {
    try { await api('/trainings/' + r.id, { method: 'PATCH', body: { status } }); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function del(id) {
    if (!confirm(t('confirmDelete'))) return;
    try { await api('/trainings/' + id, { method: 'DELETE' }); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={t('trainings')} subtitle={t('trainingsNote')} actions={admin && (
        <button className="btn primary" onClick={() => { setForm(EMPTY); setShow(true); }}>+ {t('addTraining')}</button>
      )} />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>{t('employee')}</th><th>{t('trainingTitle')}</th><th>{t('provider')}</th><th>{t('startDate')}</th><th>{t('endDate')}</th><th className="right">{t('hours')}</th><th>{t('statusLabel')}</th><th>{t('certificate')}</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><b>{r.employee_name}</b><div className="tiny muted mono">{r.employee_code}</div></td>
                <td>{r.title}</td>
                <td>{r.provider || '-'}</td>
                <td className="mono">{r.start_date || '-'}</td>
                <td className="mono">{r.end_date || '-'}</td>
                <td className="right mono">{r.hours || 0}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="mono tiny">{r.certificate_no || '-'}</td>
                <td>
                  {admin && r.status !== 'Completed' && <button className="btn small approve" onClick={() => setStatus(r, 'Completed')}>{t('markDone')}</button>}{' '}
                  {admin && <button className="btn small reject" onClick={() => del(r.id)}>{t('delete')}</button>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={9} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      {show && (
        <Modal title={t('addTraining')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="trainingForm" disabled={busy}>{busy ? '...' : t('save')}</button></>}>
          <form id="trainingForm" onSubmit={create}>
            <div className="row2">
              <div className="field"><label>{t('employee')} *</label>
                <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}>
                  <option value="">-</option>
                  {emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}
                </select>
              </div>
              <div className="field"><label>{t('trainingTitle')} *</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            </div>
            <div className="row2">
              <div className="field"><label>{t('provider')}</label><input value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} /></div>
              <div className="field"><label>{t('hours')}</label><input type="number" min="0" step="0.5" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('startDate')}</label><input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div className="field"><label>{t('endDate')}</label><input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
              <div className="field"><label>{t('statusLabel')}</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="row2">
              <div className="field"><label>{t('certificate')}</label><input value={form.certificate_no} onChange={(e) => setForm({ ...form, certificate_no: e.target.value })} /></div>
              <div className="field"><label>{t('note')}</label><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
