'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

const EMPTY = {
  code: '', name: '', email: '', phone: '', address: '', emergency_contact: '',
  department_id: '', designation_id: '', branch_id: '', shift_id: '',
  joining_date: '', date_of_birth: '', employment_type: 'full_time', status: 'Active',
  basic_salary: '', house_rent: '', medical: '', transport: '', other_allowance: '',
  bank_account: '', bkash_number: '', create_login: false, login_password: '',
};

export default function EmployeesPage() {
  const { t, fmtMoney, fmtNum } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ departments: [], designations: [], branches: [], shifts: [] });
  const [customFields, setCustomFields] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [customVals, setCustomVals] = useState({});
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState('profile');
  const [settlement, setSettlement] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [cfForm, setCfForm] = useState({ label: '', type: 'text', required: false });
  const [doc, setDoc] = useState({ title: '', file_name: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function load() {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    setRows(await api('/employees?' + qs.toString()));
  }
  async function loadMeta() {
    const [departments, designations, branches, shifts, cf] = await Promise.all([
      api('/departments'), api('/designations'), api('/branches'), api('/shifts'), api('/custom-fields'),
    ]);
    setMeta({ departments, designations, branches, shifts });
    setCustomFields(cf);
  }
  useEffect(() => { load(); loadMeta(); }, []);
  useEffect(() => { const id = setTimeout(load, 250); return () => clearTimeout(id); }, [q, status]);

  async function openDetail(id) {
    setDetail(await api('/employees/' + id));
    setTab('profile');
    setSettlement(null);
  }
  async function reloadDetail() { if (detail) setDetail(await api('/employees/' + detail.id)); }

  async function createEmployee(e) {
    e.preventDefault();
    try {
      await api('/employees', { method: 'POST', body: { ...form, custom: customVals } });
      setShowAdd(false); setForm(EMPTY); setCustomVals({});
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }

  async function toggleTask(task) {
    await api(`/onboarding-tasks/${task.id}`, { method: 'PATCH', body: { done: !task.done } });
    reloadDetail();
  }
  async function addDoc(e) {
    e.preventDefault();
    try {
      await api(`/employees/${detail.id}/documents`, { method: 'POST', body: doc });
      setDoc({ title: '', file_name: '' }); reloadDetail(); toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }
  async function loadSettlement() {
    try { setSettlement(await api(`/employees/${detail.id}/final-settlement`)); }
    catch (e) { toast(e.message, true); }
  }
  async function resign() {
    if (!confirm(t('confirmDelete'))) return;
    try { await api(`/employees/${detail.id}/resign`, { method: 'POST', body: {} }); reloadDetail(); load(); toast(t('saved')); }
    catch (e) { toast(e.message, true); }
  }
  async function addCustomField(e) {
    e.preventDefault();
    try { await api('/custom-fields', { method: 'POST', body: cfForm }); setCfForm({ label: '', type: 'text', required: false }); loadMeta(); toast(t('saved')); }
    catch (e) { toast(e.message, true); }
  }
  async function delCustomField(id) {
    await api('/custom-fields/' + id, { method: 'DELETE' }); loadMeta();
  }

  return (
    <>
      <PageHead
        title={t('employees')}
        subtitle={`${fmtNum(rows.length)} ${t('employees')}`}
        actions={<>
          <button className="btn" onClick={() => setShowCustom(true)}>{t('customFields')}</button>
          <button className="btn primary" onClick={() => setShowAdd(true)}>+ {t('addEmployee')}</button>
        </>}
      />
      <div className="toolbar">
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('all')}</option>
          {['Active', 'Inactive', 'Resigned'].map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr>
            <th>{t('employee')}</th><th>{t('code')}</th><th>{t('department')}</th><th>{t('designation')}</th>
            <th>{t('branch')}</th><th>{t('joiningDate')}</th><th className="right">{t('basic')}</th><th>{t('statusLabel')}</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="clickable" onClick={() => openDetail(r.id)}>
                <td><b>{r.name}</b><div className="tiny muted">{r.email}</div></td>
                <td className="mono">{r.code}</td>
                <td>{r.department_name || '-'}</td>
                <td>{r.designation_name || '-'}</td>
                <td>{r.branch_name || '-'}</td>
                <td className="mono">{r.joining_date || '-'}</td>
                <td className="right mono">{fmtMoney(r.basic_salary_minor)}</td>
                <td><StatusBadge status={r.status} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <Modal title={t('addEmployee')} onClose={() => setShowAdd(false)} wide footer={<>
          <button className="btn" onClick={() => setShowAdd(false)}>{t('cancel')}</button>
          <button className="btn primary" form="empForm">{t('save')}</button>
        </>}>
          <form id="empForm" onSubmit={createEmployee}>
            <div className="row3">
              <div className="field"><label>{t('name')} *</label><input required value={form.name} onChange={set('name')} /></div>
              <div className="field"><label>{t('code')}</label><input value={form.code} onChange={set('code')} placeholder="EMP-0009" /></div>
              <div className="field"><label>{t('email')}</label><input type="email" value={form.email} onChange={set('email')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('phone')}</label><input value={form.phone} onChange={set('phone')} /></div>
              <div className="field"><label>{t('dob')}</label><input type="date" value={form.date_of_birth} onChange={set('date_of_birth')} /></div>
              <div className="field"><label>{t('joiningDate')}</label><input type="date" value={form.joining_date} onChange={set('joining_date')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('department')}</label><select value={form.department_id} onChange={set('department_id')}><option value="">-</option>{meta.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
              <div className="field"><label>{t('designation')}</label><select value={form.designation_id} onChange={set('designation_id')}><option value="">-</option>{meta.designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
              <div className="field"><label>{t('branch')}</label><select value={form.branch_id} onChange={set('branch_id')}><option value="">-</option>{meta.branches.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('shift')}</label><select value={form.shift_id} onChange={set('shift_id')}><option value="">-</option>{meta.shifts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
              <div className="field"><label>{t('employmentType')}</label><select value={form.employment_type} onChange={set('employment_type')}>
                <option value="full_time">{t('fullTime')}</option><option value="part_time">{t('partTime')}</option>
                <option value="contract">{t('contract')}</option><option value="intern">{t('intern')}</option>
              </select></div>
              <div className="field"><label>{t('bankAccount')}</label><input value={form.bank_account} onChange={set('bank_account')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('bkashNumber')}</label><input value={form.bkash_number} onChange={set('bkash_number')} /></div>
              <div className="field"><label>{t('emergencyContact') || 'Emergency contact'}</label><input value={form.emergency_contact} onChange={set('emergency_contact')} /></div>
              <div className="field"><label>{t('address')}</label><input value={form.address} onChange={set('address')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('basic')} (৳)</label><input type="number" value={form.basic_salary} onChange={set('basic_salary')} /></div>
              <div className="field"><label>{t('houseRent')} (৳)</label><input type="number" value={form.house_rent} onChange={set('house_rent')} /></div>
              <div className="field"><label>{t('medical')} (৳)</label><input type="number" value={form.medical} onChange={set('medical')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('transport')} (৳)</label><input type="number" value={form.transport} onChange={set('transport')} /></div>
              <div className="field"><label>{t('otherAllowance')} (৳)</label><input type="number" value={form.other_allowance} onChange={set('other_allowance')} /></div>
              <div className="field"><label>{t('createLogin')}</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                  <input type="checkbox" checked={form.create_login} onChange={set('create_login')} style={{ width: 'auto' }} />
                  <input type="text" placeholder={t('loginPassword')} value={form.login_password} onChange={set('login_password')} disabled={!form.create_login} style={{ flex: 1 }} />
                </label>
              </div>
            </div>
            {customFields.length > 0 && (
              <div className="row3">
                {customFields.map((f) => (
                  <div className="field" key={f.id}>
                    <label>{f.label}{f.required ? ' *' : ''}</label>
                    <input value={customVals[f.id] || ''} onChange={(e) => setCustomVals({ ...customVals, [f.id]: e.target.value })} />
                  </div>
                ))}
              </div>
            )}
          </form>
        </Modal>
      )}

      {showCustom && (
        <Modal title={t('customFields')} onClose={() => setShowCustom(false)}>
          {customFields.map((f) => (
            <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <span>{f.label} <span className="tiny muted">({f.type}{f.required ? ', ' + t('requiredField') : ''})</span></span>
              <button className="btn small reject" onClick={() => delCustomField(f.id)}>{t('delete')}</button>
            </div>
          ))}
          <form onSubmit={addCustomField} style={{ marginTop: 14 }}>
            <div className="row2">
              <div className="field"><label>{t('fieldLabel')}</label><input required value={cfForm.label} onChange={(e) => setCfForm({ ...cfForm, label: e.target.value })} /></div>
              <div className="field"><label>{t('fieldType')}</label>
                <select value={cfForm.type} onChange={(e) => setCfForm({ ...cfForm, type: e.target.value })}>
                  <option value="text">Text</option><option value="number">Number</option><option value="date">Date</option>
                </select>
              </div>
            </div>
            <button className="btn primary small">+ {t('addCustomField')}</button>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.name} · ${detail.code}`} onClose={() => setDetail(null)} wide>
          <div className="tabs">
            {['profile', 'documents', 'onboardingTasks', 'finalSettlement'].map((k) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'finalSettlement' && !settlement) loadSettlement(); }}>{t(k)}</button>
            ))}
          </div>
          {tab === 'profile' && (
            <>
              <div className="grid cols2e">
                <div>
                  <div><b>{t('department')}:</b> {detail.department_name || '-'}</div>
                  <div><b>{t('designation')}:</b> {detail.designation_name || '-'}</div>
                  <div><b>{t('branch')}:</b> {detail.branch_name || '-'}</div>
                  <div><b>{t('shift')}:</b> {detail.shift_name || '-'}</div>
                  <div><b>{t('joiningDate')}:</b> {detail.joining_date || '-'}</div>
                  <div><b>{t('email')}:</b> {detail.email || '-'}</div>
                  <div><b>{t('phone')}:</b> {detail.phone || '-'}</div>
                  <div><b>{t('statusLabel')}:</b> <StatusBadge status={detail.status} /></div>
                </div>
                <div>
                  <div><b>{t('basic')}:</b> {fmtMoney(detail.basic_salary_minor)}</div>
                  <div><b>{t('houseRent')}:</b> {fmtMoney(detail.house_rent_minor)}</div>
                  <div><b>{t('medical')}:</b> {fmtMoney(detail.medical_minor)}</div>
                  <div><b>{t('transport')}:</b> {fmtMoney(detail.transport_minor)}</div>
                  <div><b>{t('otherAllowance')}:</b> {fmtMoney(detail.other_allowance_minor)}</div>
                  <div><b>{t('bankAccount')}:</b> {detail.bank_account || '-'}</div>
                  <div><b>{t('bkashNumber')}:</b> {detail.bkash_number || '-'}</div>
                </div>
              </div>
              {detail.custom?.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <h3 style={{ fontSize: 14 }}>{t('customFields')}</h3>
                  {detail.custom.map((c) => <div key={c.field_id}><b>{c.label}:</b> {c.value || '-'}</div>)}
                </div>
              )}
              {detail.status !== 'Resigned' && (
                <div style={{ marginTop: 16 }}>
                  <button className="btn small reject" onClick={resign}>{t('resign')}</button>
                </div>
              )}
            </>
          )}
          {tab === 'documents' && (
            <>
              {detail.documents.map((d) => (
                <div key={d.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                  <b>{d.title}</b> <span className="tiny muted">{d.file_name}</span>
                </div>
              ))}
              {detail.documents.length === 0 && <div className="empty">{t('noData')}</div>}
              <form onSubmit={addDoc} style={{ marginTop: 12 }}>
                <div className="row2">
                  <div className="field"><label>{t('docTitle')}</label><input required value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} /></div>
                  <div className="field"><label>{t('fileName')}</label><input value={doc.file_name} onChange={(e) => setDoc({ ...doc, file_name: e.target.value })} /></div>
                </div>
                <button className="btn primary small">+ {t('addDocument')}</button>
              </form>
            </>
          )}
          {tab === 'onboardingTasks' && (
            <>
              {detail.onboarding.map((task) => (
                <div key={task.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                  <input type="checkbox" checked={!!task.done} onChange={() => toggleTask(task)} style={{ width: 'auto' }} />
                  <span style={{ flex: 1, textDecoration: task.done ? 'line-through' : 'none' }}>{task.title}</span>
                  <span className="tiny muted">{task.owner} · {task.due_date}</span>
                </div>
              ))}
              {detail.onboarding.length === 0 && <div className="empty">{t('noData')}</div>}
            </>
          )}
          {tab === 'finalSettlement' && (
            settlement ? (
              <div>
                <div><b>{t('gross')}:</b> {fmtMoney(settlement.pending_salary_minor)}</div>
                <div><b>{t('pf')}:</b> {fmtMoney(settlement.pf_employee_minor)}</div>
                <div><b>PF company:</b> {fmtMoney(settlement.pf_company_minor)}</div>
                <div><b>Gratuity:</b> {fmtMoney(settlement.gratuity_minor)}</div>
                <div><b>{t('loan')}:</b> -{fmtMoney(settlement.loan_outstanding_minor)}</div>
                <div style={{ marginTop: 8, fontSize: 16 }}><b>{t('netPay')}:</b> {fmtMoney(settlement.net_minor)}</div>
                <div className="tiny muted" style={{ marginTop: 8 }}>{settlement.status}. {settlement.note}</div>
              </div>
            ) : <div className="empty">...</div>
          )}
        </Modal>
      )}
    </>
  );
}
