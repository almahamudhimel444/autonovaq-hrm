'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

export default function TrashPage() {
  const { t } = useT();
  const toast = useToast();
  const [modules, setModules] = useState([]);
  const [active, setActive] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);

  async function loadModules() {
    try {
      const res = await api('/trash');
      setModules(res.modules || []);
      if (!active && res.modules?.length) {
        const first = res.modules.find((m) => m.count > 0) || res.modules[0];
        setActive(first.key);
      }
    } catch (e) { toast(e.message, true); }
  }
  async function loadRows(key) {
    try {
      const res = await api('/trash?module=' + key);
      setRows(res.rows || []);
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { loadModules(); }, []);
  useEffect(() => { if (active) loadRows(active); }, [active]);

  async function refresh() {
    await loadModules();
    if (active) await loadRows(active);
  }
  async function restore(id) {
    setBusy(true);
    try {
      await api(`/trash/${active}/${id}/restore`, { method: 'POST', body: {} });
      toast(t('restore'));
      await refresh();
    } catch (e) { toast(e.message, true); }
    finally { setBusy(false); }
  }
  async function purge(id) {
    if (!confirm(t('confirmDeleteForever'))) return;
    setBusy(true);
    try {
      await api(`/trash/${active}/${id}`, { method: 'DELETE' });
      toast(t('deleteForever'));
      await refresh();
    } catch (e) { toast(e.message, true); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHead title={t('trashBin')} subtitle={t('trashNote')} />
      <div className="toolbar" style={{ flexWrap: 'wrap' }}>
        {modules.map((m) => (
          <button key={m.key} className={`btn small ${active === m.key ? 'primary' : ''}`} onClick={() => setActive(m.key)}>
            {t(m.label)} ({m.count})
          </button>
        ))}
      </div>
      <div className="card table-wrap">
        {rows.length === 0 ? <div className="empty">{t('trashEmpty')}</div> : (
          <table>
            <thead><tr><th>{t('name')}</th><th>{t('details')}</th><th>{t('deletedAt')}</th><th>{t('actions')}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b></td>
                  <td className="tiny muted">{r.detail || '—'}</td>
                  <td className="mono tiny">{(r.deleted_at || '').slice(0, 19).replace('T', ' ')}</td>
                  <td>
                    <div className="pill-row">
                      <button className="btn small approve" disabled={busy} onClick={() => restore(r.id)}>{t('restore')}</button>
                      <button className="btn small reject" disabled={busy} onClick={() => purge(r.id)}>{t('deleteForever')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
