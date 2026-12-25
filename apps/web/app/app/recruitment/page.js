'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

export default function RecruitmentPage() {
  const { t } = useT();
  const toast = useToast();
  const [tab, setTab] = useState('jobs');
  const [jobs, setJobs] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [depts, setDepts] = useState([]);
  const [showJob, setShowJob] = useState(false);
  const [showApp, setShowApp] = useState(false);
  const [job, setJob] = useState({ title: '', department_id: '', location: '', description: '', type: 'full_time', status: 'Open' });
  const [app, setApp] = useState({ job_id: '', name: '', email: '', phone: '', status: 'Applied', interview_at: '', notes: '' });

  async function load() {
    try { const [j, a, d] = await Promise.all([api('/jobs'), api('/applicants'), api('/departments')]); setJobs(j); setApplicants(a); setDepts(d); }
    catch (e) { toast(e.message, true); }
  }
  useEffect(() => { load(); }, []);

  async function createJob(e) { e.preventDefault(); try { await api('/jobs', { method: 'POST', body: { ...job, department_id: job.department_id || null } }); setShowJob(false); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }
  async function createApp(e) { e.preventDefault(); try { await api('/applicants', { method: 'POST', body: { ...app, job_id: app.job_id || null } }); setShowApp(false); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }
  async function setStatus(a, status) { try { await api('/applicants/' + a.id, { method: 'PATCH', body: { status } }); load(); } catch (e) { toast(e.message, true); } }
  async function hire(a) { if (!confirm(t('confirmDelete'))) return; try { await api(`/applicants/${a.id}/hire`, { method: 'POST', body: {} }); toast(t('saved')); load(); } catch (e) { toast(e.message, true); } }

  return (
    <>
      <PageHead title={t('recruitment')} actions={<>
        <button className="btn" onClick={() => setShowApp(true)}>+ {t('addApplicant')}</button>
        <button className="btn primary" onClick={() => setShowJob(true)}>+ {t('addJob')}</button>
      </>} />
      <div className="tabs">
        <button className={tab === 'jobs' ? 'on' : ''} onClick={() => setTab('jobs')}>{t('jobs')} ({jobs.length})</button>
        <button className={tab === 'applicants' ? 'on' : ''} onClick={() => setTab('applicants')}>{t('applicants')} ({applicants.length})</button>
      </div>
      {tab === 'jobs' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>{t('jobTitle')}</th><th>{t('department')}</th><th>{t('location')}</th><th>{t('status')}</th><th>{t('applicants')}</th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td><b>{j.title}</b><div className="tiny muted">{j.description}</div></td>
                  <td>{j.department_name || '-'}</td><td>{j.location || '-'}</td><td><StatusBadge status={j.status} /></td><td>{j.applicant_count}</td>
                </tr>
              ))}
              {jobs.length === 0 && <tr><td colSpan={5} className="empty">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {tab === 'applicants' && (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>{t('candidateName')}</th><th>{t('jobTitle')}</th><th>{t('email')}</th><th>{t('phone')}</th><th>{t('status')}</th><th>{t('actions')}</th></tr></thead>
            <tbody>
              {applicants.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b><div className="tiny muted">{a.interview_at ? `${t('interviewAt')}: ${a.interview_at}` : ''}</div></td>
                  <td>{a.job_title || '-'}</td><td>{a.email || '-'}</td><td>{a.phone || '-'}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td><div className="pill-row">
                    <select value={a.status} onChange={(e) => setStatus(a, e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '5px 8px', fontSize: 12.5 }}>
                      {['Applied', 'Interview', 'Offered', 'Hired', 'Rejected'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                    {a.status !== 'Hired' && <button className="btn small primary" onClick={() => hire(a)}>{t('hire')}</button>}
                  </div></td>
                </tr>
              ))}
              {applicants.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {showJob && (
        <Modal title={t('addJob')} onClose={() => setShowJob(false)} footer={<><button className="btn" onClick={() => setShowJob(false)}>{t('cancel')}</button><button className="btn primary" form="jobForm">{t('save')}</button></>}>
          <form id="jobForm" onSubmit={createJob}>
            <div className="field"><label>{t('jobTitle')}</label><input required value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} /></div>
            <div className="row2">
              <div className="field"><label>{t('department')}</label><select value={job.department_id} onChange={(e) => setJob({ ...job, department_id: e.target.value })}><option value="">-</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
              <div className="field"><label>{t('location')}</label><input value={job.location} onChange={(e) => setJob({ ...job, location: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('description')}</label><textarea rows={3} value={job.description} onChange={(e) => setJob({ ...job, description: e.target.value })} /></div>
          </form>
        </Modal>
      )}
      {showApp && (
        <Modal title={t('addApplicant')} onClose={() => setShowApp(false)} footer={<><button className="btn" onClick={() => setShowApp(false)}>{t('cancel')}</button><button className="btn primary" form="appForm">{t('save')}</button></>}>
          <form id="appForm" onSubmit={createApp}>
            <div className="row2">
              <div className="field"><label>{t('candidateName')}</label><input required value={app.name} onChange={(e) => setApp({ ...app, name: e.target.value })} /></div>
              <div className="field"><label>{t('jobTitle')}</label><select value={app.job_id} onChange={(e) => setApp({ ...app, job_id: e.target.value })}><option value="">-</option>{jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}</select></div>
            </div>
            <div className="row2">
              <div className="field"><label>{t('email')}</label><input type="email" value={app.email} onChange={(e) => setApp({ ...app, email: e.target.value })} /></div>
              <div className="field"><label>{t('phone')}</label><input value={app.phone} onChange={(e) => setApp({ ...app, phone: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('interviewAt')}</label><input value={app.interview_at} onChange={(e) => setApp({ ...app, interview_at: e.target.value })} placeholder="2026-12-30 10:00" /></div>
          </form>
        </Modal>
      )}
    </>
  );
}
