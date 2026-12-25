'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

export default function ApprovalsPage() {
  const { t } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState('Pending');
  const [note, setNote] = useState({});

  async function load() { try { setRows(await api('/approvals')); } catch (e) { toast(e.message, true); } }
  useEffect(() => { load(); }, []);

  async function decide(r, decision) {
    try {
      await api('/approvals/decide', { method: 'POST', body: { type: r.type, id: r.id, decision, note: note[r.key] || '' } });
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }

  const shown = rows.filter((r) => filter === 'All' || r.status === filter);
  const pendingCount = rows.filter((r) => r.status === 'Pending').length;

  return (
    <>
      <PageHead title={t('approvalsInbox')} subtitle={`${pendingCount} ${t('pending')}`} />
      <div className="tabs">
        {['Pending', 'Approved', 'Rejected', 'All'].map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{t(f.toLowerCase()) || f}</button>
        ))}
      </div>
      {shown.length === 0 && <div className="card empty">{t('noData')}</div>}
      {shown.map((r) => (
        <div className="card" key={r.key} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge b-blue">{r.type.replace('_', ' ')}</span>
            <b>{r.employee_name}</b>
            <span style={{ flex: 1, minWidth: 180 }}>{r.title}</span>
            <StatusBadge status={r.status} />
          </div>
          <div className="tiny muted" style={{ marginTop: 4 }}>{r.subtitle}</div>
          {r.status === 'Pending' && (
            <div className="pill-row" style={{ marginTop: 10, alignItems: 'center' }}>
              <input placeholder={t('note')} value={note[r.key] || ''} onChange={(e) => setNote({ ...note, [r.key]: e.target.value })}
                style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '6px 10px', minWidth: 200 }} />
              <button className="btn small approve" onClick={() => decide(r, 'Approved')}>{t('approve')}</button>
              <button className="btn small reject" onClick={() => decide(r, 'Rejected')}>{t('reject')}</button>
            </div>
          )}
        </div>
      ))}
    </>
  );
}
