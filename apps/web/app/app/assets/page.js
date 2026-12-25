'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

export default function AssetsPage() {
  const { t } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [show, setShow] = useState(false);
  const [assigning, setAssigning] = useState(null);
  const [empId, setEmpId] = useState('');
  const [form, setForm] = useState({ tag: '', name: '', type: 'Laptop' });

  async function load() { try { const [a, e] = await Promise.all([api('/assets'), api('/employees?status=Active')]); setRows(a); setEmps(e); } catch (e) { toast(e.message, true); } }
  useEffect(() => { load(); }, []);

  async function create(e) { e.preventDefault(); try { await api('/assets', { method: 'POST', body: form }); setShow(false); setForm({ tag: '', name: '', type: 'Laptop' }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }
  async function assign(e) { e.preventDefault(); try { await api(`/assets/${assigning.id}/assign`, { method: 'POST', body: { employee_id: Number(empId) } }); setAssigning(null); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }
  async function doReturn(a) { try { await api(`/assets/${a.id}/return`, { method: 'POST', body: {} }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }

  return (
    <>
      <PageHead title={t('assets')} actions={<button className="btn primary" onClick={() => setShow(true)}>+ {t('addAsset')}</button>} />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>{t('tag')}</th><th>{t('name')}</th><th>{t('assetType')}</th><th>{t('status')}</th><th>{t('assignedTo')}</th><th>{t('actions')}</th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="mono">{a.tag}</td><td><b>{a.name}</b></td><td>{a.type}</td><td><StatusBadge status={a.status} /></td>
                <td>{a.assigned_employee_name || '-'}</td>
                <td><div className="pill-row">
                  {a.status !== 'Assigned' && <button className="btn small" onClick={() => { setAssigning(a); setEmpId(''); }}>{t('assign')}</button>}
                  {a.status === 'Assigned' && <button className="btn small reject" onClick={() => doReturn(a)}>{t('returnAsset')}</button>}
                </div></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      {show && (
        <Modal title={t('addAsset')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="assetForm">{t('save')}</button></>}>
          <form id="assetForm" onSubmit={create}>
            <div className="field"><label>{t('tag')}</label><input required value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })} placeholder="AST-003" /></div>
            <div className="field"><label>{t('name')}</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="field"><label>{t('assetType')}</label><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['Laptop', 'Desktop', 'Mobile', 'Monitor', 'Equipment', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></div>
          </form>
        </Modal>
      )}
      {assigning && (
        <Modal title={`${t('assign')} — ${assigning.name}`} onClose={() => setAssigning(null)} footer={<><button className="btn" onClick={() => setAssigning(null)}>{t('cancel')}</button><button className="btn primary" form="assignForm">{t('save')}</button></>}>
          <form id="assignForm" onSubmit={assign}>
            <div className="field"><label>{t('employee')}</label><select required value={empId} onChange={(e) => setEmpId(e.target.value)}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code})</option>)}</select></div>
          </form>
        </Modal>
      )}
    </>
  );
}
