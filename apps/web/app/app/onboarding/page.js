'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

export default function OnboardingPage() {
  const { t } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [detail, setDetail] = useState(null);

  async function load() {
    try {
      const emps = await api('/employees');
      const withTasks = await Promise.all(emps.map((e) => api('/employees/' + e.id).then((d) => ({ ...e, onboarding: d.onboarding }))));
      setRows(withTasks.filter((e) => e.onboarding.some((x) => !x.done)));
    } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, []);

  async function toggle(task) {
    await api(`/onboarding-tasks/${task.id}`, { method: 'PATCH', body: { done: !task.done } });
    setDetail({ ...detail, onboarding: detail.onboarding.map((x) => x.id === task.id ? { ...x, done: !x.done } : x) });
    toast(t('saved'));
  }

  return (
    <>
      <PageHead title={t('onboarding')} subtitle={t('employeesOnboarding')} />
      {rows.length === 0 && <div className="card empty">{t('allTasksDone')}</div>}
      <div className="grid cols2e">
        {rows.map((e) => (
          <div className="card" key={e.id} style={{ cursor: 'pointer' }} onClick={() => setDetail(e)}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <b>{e.name} <span className="tiny muted">{e.code}</span></b>
              <span className="badge b-amber">{e.onboarding.filter((x) => !x.done).length} {t('pendingTasks')}</span>
            </div>
            <div className="tiny muted" style={{ marginTop: 4 }}>{e.department_name} · {e.designation_name}</div>
            <div className="bar"><i style={{ width: `${(e.onboarding.filter((x) => x.done).length / Math.max(1, e.onboarding.length)) * 100}%` }} /></div>
          </div>
        ))}
      </div>
      {detail && (
        <div className="modal-back" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) setDetail(null); }}>
          <div className="modal">
            <div className="modal-head"><h2>{detail.name} — {t('onboardingTasks')}</h2><button className="close-x" onClick={() => setDetail(null)}>✕</button></div>
            <div className="modal-body">
              {detail.onboarding.map((task) => (
                <label key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                  <input type="checkbox" checked={!!task.done} onChange={() => toggle(task)} style={{ width: 'auto' }} />
                  <span style={{ flex: 1, textDecoration: task.done ? 'line-through' : 'none' }}>{task.title}</span>
                  <span className="tiny muted">{task.owner} · {task.due_date}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
