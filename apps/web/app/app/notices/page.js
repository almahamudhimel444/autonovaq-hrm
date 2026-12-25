'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, useToast } from '@/components/ui';

export default function NoticesPage() {
  const { t } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [branches, setBranches] = useState([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ title: '', body: '', branch_id: '', important: false });

  async function load() { try { setRows(await api('/notices')); } catch (e) { toast(e.message, true); } }
  useEffect(() => { load(); api('/branches').then(setBranches).catch(() => {}); }, []);

  async function create(e) {
    e.preventDefault();
    try { await api('/notices', { method: 'POST', body: { ...form, branch_id: form.branch_id || null, important: form.important } }); setShow(false); setForm({ title: '', body: '', branch_id: '', important: false }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function markRead(id) { await api(`/notices/${id}/read`, { method: 'POST', body: {} }); load(); }

  return (
    <>
      <PageHead title={t('notices')} actions={<button className="btn primary" onClick={() => setShow(true)}>+ {t('addNotice')}</button>} />
      {rows.length === 0 && <div className="card empty">{t('noData')}</div>}
      {rows.map((n) => (
        <div className="card" key={n.id} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {n.important ? <span className="badge b-red">{t('important')}</span> : null}
            <h3 style={{ fontSize: 16 }}>{n.title}</h3>
            <span className="tiny muted" style={{ marginLeft: 'auto' }}>{n.created_at?.slice(0, 10)}</span>
          </div>
          <p style={{ margin: '8px 0 10px' }}>{n.body}</p>
          <div className="pill-row" style={{ alignItems: 'center' }}>
            <span className="tiny muted">{t('readBy')}: {n.read_count}</span>
            {!n.read_by_me && <button className="btn small" onClick={() => markRead(n.id)}>{t('markRead')}</button>}
            {!!n.read_by_me && <span className="badge b-green">{t('done')}</span>}
          </div>
        </div>
      ))}
      {show && (
        <Modal title={t('addNotice')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="noticeForm">{t('save')}</button></>}>
          <form id="noticeForm" onSubmit={create}>
            <div className="field"><label>{t('title')}</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="field"><label>{t('body')}</label><textarea rows={4} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
            <div className="row2">
              <div className="field"><label>{t('branchOptional')}</label>
                <select value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
                  <option value="">{t('all')}</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div className="field"><label>{t('important')}</label>
                <input type="checkbox" checked={form.important} onChange={(e) => setForm({ ...form, important: e.target.checked })} style={{ width: 'auto', marginTop: 8 }} />
              </div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
