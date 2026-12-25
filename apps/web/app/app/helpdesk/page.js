'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

export default function HelpdeskPage() {
  const { t } = useT();
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [rows, setRows] = useState([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ category: 'Salary', subject: '', body: '', priority: 'Normal' });
  const [detail, setDetail] = useState(null);
  const [reply, setReply] = useState('');
  const isAdmin = user && ['company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(user.role);

  async function load() { try { setRows(await api('/tickets')); } catch (e) { toast(e.message, true); } }
  useEffect(() => { setUser(getUser()); }, []);
  useEffect(() => { if (user) load(); }, [user]);

  async function create(e) {
    e.preventDefault();
    try { await api('/tickets', { method: 'POST', body: form }); setShow(false); setForm({ category: 'Salary', subject: '', body: '', priority: 'Normal' }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function open(id) { setDetail(await api('/tickets/' + id)); setReply(''); }
  async function sendReply(e) {
    e.preventDefault();
    try { await api(`/tickets/${detail.id}/replies`, { method: 'POST', body: { body: reply } }); setReply(''); open(detail.id); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function setStatus(status) {
    try { await api('/tickets/' + detail.id, { method: 'PATCH', body: { status } }); open(detail.id); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={isAdmin ? t('helpdesk') : t('myTickets')} actions={<button className="btn primary" onClick={() => setShow(true)}>+ {t('newTicket')}</button>} />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>#{t('subject')}</th>{isAdmin && <th>{t('employee')}</th>}<th>{t('category')}</th><th>{t('priority')}</th><th>{t('status')}</th><th>{t('date')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="clickable" onClick={() => open(r.id)}>
                <td><b>{r.subject}</b> <span className="tiny muted">({r.reply_count})</span></td>
                {isAdmin && <td>{r.employee_name}</td>}
                <td>{r.category}</td><td>{r.priority}</td><td><StatusBadge status={r.status} /></td><td className="mono">{r.created_at?.slice(0, 10)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      {show && (
        <Modal title={t('newTicket')} onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" form="ticketForm">{t('save')}</button></>}>
          <form id="ticketForm" onSubmit={create}>
            <div className="row2">
              <div className="field"><label>{t('category')}</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['Salary', 'Leave', 'Documents', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div className="field"><label>{t('priority')}</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{['Low', 'Normal', 'High'].map((x) => <option key={x}>{x}</option>)}</select></div>
            </div>
            <div className="field"><label>{t('subject')}</label><input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
            <div className="field"><label>{t('message')}</label><textarea rows={4} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
          </form>
        </Modal>
      )}
      {detail && (
        <Modal title={`${detail.subject} · #${detail.id}`} onClose={() => setDetail(null)} wide>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>
            <StatusBadge status={detail.status} />
            <span className="tiny muted">{detail.employee_name} · {detail.category} · {detail.priority}</span>
            {isAdmin && (
              <select value={detail.status} onChange={(e) => setStatus(e.target.value)} style={{ marginLeft: 'auto', border: '1px solid var(--line)', borderRadius: 8, padding: '5px 8px' }}>
                {['Open', 'In Progress', 'Resolved'].map((s) => <option key={s}>{s}</option>)}
              </select>
            )}
          </div>
          <div className="card" style={{ marginBottom: 10 }}>{detail.body}</div>
          {detail.replies.map((r) => (
            <div key={r.id} style={{ padding: '8px 10px', marginBottom: 6, borderRadius: 10, background: 'var(--card2)' }}>
              <div className="tiny"><b>{r.author_name}</b> <span className="muted">({r.author_role})</span></div>
              <div>{r.body}</div>
            </div>
          ))}
          <form onSubmit={sendReply} style={{ marginTop: 10 }}>
            <div className="field"><label>{t('reply')}</label><textarea rows={2} required value={reply} onChange={(e) => setReply(e.target.value)} /></div>
            <button className="btn primary small">{t('sendReply')}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
