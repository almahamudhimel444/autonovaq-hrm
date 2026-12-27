'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

const EMPTY = {
  code: '', name: '', email: '', phone: '', address: '', emergency_contact: '', nid_number: '',
  blood_group: '', emergency_name: '', emergency_relation: '', permanent: true, expense_auto_approve: false,
  department_id: '', designation_id: '', branch_id: '', shift_id: '',
  joining_date: '', date_of_birth: '', employment_type: 'full_time', status: 'Active',
  basic_salary: '', house_rent: '', medical: '', transport: '', other_allowance: '',
  bank_account: '', bkash_number: '', create_login: false, login_password: '',
};

const STATUSES = ['Active', 'Inactive', 'Resigned'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function takaOf(minor) {
  const v = Number(minor || 0) / 100;
  return v ? String(Number(v.toFixed(2))) : '';
}

function initialsOf(name) {
  return (name || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();
}

function fileToImageDataUrl(file, maxDim) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function readFileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
}

function downloadDataUrl(url, filename) {
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function makeEditForm(d) {
  return {
    name: d.name || '', code: d.code || '', email: d.email || '', phone: d.phone || '',
    address: d.address || '', emergency_contact: d.emergency_contact || '', nid_number: d.nid_number || '',
    blood_group: d.blood_group || '', emergency_name: d.emergency_name || '', emergency_relation: d.emergency_relation || '',
    permanent: !!d.permanent, expense_auto_approve: !!d.expense_auto_approve,
    department_id: d.department_id ? String(d.department_id) : '',
    designation_id: d.designation_id ? String(d.designation_id) : '',
    branch_id: d.branch_id ? String(d.branch_id) : '',
    shift_id: d.shift_id ? String(d.shift_id) : '',
    joining_date: d.joining_date || '', date_of_birth: d.date_of_birth || '',
    employment_type: d.employment_type || 'full_time', status: d.status || 'Active',
    basic_salary: takaOf(d.basic_salary_minor), house_rent: takaOf(d.house_rent_minor),
    medical: takaOf(d.medical_minor), transport: takaOf(d.transport_minor), other_allowance: takaOf(d.other_allowance_minor),
    bank_account: d.bank_account || '', bkash_number: d.bkash_number || '',
  };
}

function kindLabel(t, kind) {
  if (kind === 'promotion') return t('promotion');
  if (kind === 'transfer') return t('transfer');
  if (kind === 'resignation') return t('resignation');
  return t('statusChange');
}

function historyLine(h) {
  if (h.kind === 'promotion') return `${h.from_designation || '—'} → ${h.to_designation || '—'}`;
  if (h.kind === 'transfer') {
    const from = [h.from_branch, h.from_department].filter(Boolean).join(' / ') || '—';
    const to = [h.to_branch, h.to_department].filter(Boolean).join(' / ') || '—';
    return `${from} → ${to}`;
  }
  return h.note || '';
}

function OrgSelect({ t, label, value, onChange, options, onAdd }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div className="inline-add">
        <select value={value} onChange={onChange}>
          <option value="">—</option>
          {options.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <button type="button" className="btn small" title={t('addNew')} onClick={onAdd}>+</button>
      </div>
    </div>
  );
}

export default function EmployeesPage() {
  const { t, fmtMoney, fmtNum } = useT();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ departments: [], designations: [], branches: [], shifts: [] });
  const [customFields, setCustomFields] = useState([]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [customVals, setCustomVals] = useState({});
  const [detail, setDetail] = useState(null);
  const [tab, setTab] = useState('profile');
  const [settlement, setSettlement] = useState(null);
  const [showCustom, setShowCustom] = useState(false);
  const [cfForm, setCfForm] = useState({ label: '', type: 'text', required: false });
  const [doc, setDoc] = useState({ title: '', file_name: '', file_url: '' });
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editCustom, setEditCustom] = useState({});
  const [editNote, setEditNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState(null);
  const [showOrg, setShowOrg] = useState(false);
  const isOwner = ['company_admin', 'superadmin'].includes(user?.role);
  useEffect(() => { setUser(getUser()); }, []);
  const [showHistory, setShowHistory] = useState(false);
  const [historyKind, setHistoryKind] = useState('');
  const [historyRows, setHistoryRows] = useState([]);
  const [probations, setProbations] = useState([]);
  const [showImport, setShowImport] = useState(false);
  const [importCsv, setImportCsv] = useState('');
  const [importResult, setImportResult] = useState(null);
  const [importBusy, setImportBusy] = useState(false);
  const canManage = ['ceo', 'company_admin', 'superadmin', 'hr_manager'].includes(user?.role);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setE = (k) => (e) => setEditForm({ ...editForm, [k]: e.target.value });

  async function load() {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (deptFilter) qs.set('departmentId', deptFilter);
    if (branchFilter) qs.set('branchId', branchFilter);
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
  useEffect(() => {
    if (canManage) api('/probations').then(setProbations).catch(() => {});
  }, [canManage]);

  async function confirmProbation(p) {
    if (!confirm(`${t('confirmProbationAsk')}: ${p.name}?`)) return;
    try {
      await api(`/employees/${p.id}/confirm-probation`, { method: 'POST', body: {} });
      toast(t('saved'));
      setProbations(await api('/probations'));
      load();
    } catch (e) { toast(e.message, true); }
  }
  async function exportEmployees() {
    try {
      const csv = await api('/employees/export');
      const blob = new Blob([typeof csv === 'string' ? csv : JSON.stringify(csv)], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'employees.csv'; a.click();
    } catch (e) { toast(e.message, true); }
  }
  async function importEmployees(e) {
    e.preventDefault();
    setImportBusy(true); setImportResult(null);
    try {
      const res = await api('/employees/import', { method: 'POST', body: { csv: importCsv } });
      setImportResult(res);
      toast(`${t('saved')}: ${res.created}` + (res.skipped.length ? `, ${t('skipped')}: ${res.skipped.length}` : ''));
      load(); loadMeta();
      if (res.created > 0) setImportCsv('');
    } catch (e) { toast(e.message, true); }
    finally { setImportBusy(false); }
  }
  useEffect(() => { const id = setTimeout(load, 250); return () => clearTimeout(id); }, [q, status, deptFilter, branchFilter]);
  useEffect(() => {
    if (!showHistory) return;
    api('/employee-history' + (historyKind ? '?kind=' + historyKind : ''))
      .then(setHistoryRows).catch((e) => toast(e.message, true));
  }, [showHistory, historyKind]);

  async function quickAddOrg(kind, labelKey, onCreated) {
    const name = window.prompt(t(labelKey));
    if (!name || !name.trim()) return;
    try {
      const created = await api('/' + kind, { method: 'POST', body: { name: name.trim() } });
      await loadMeta();
      onCreated(String(created.id));
      toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }

  async function openDetail(id) {
    const d = await api('/employees/' + id);
    setDetail(d);
    setTab('profile');
    setSettlement(null);
    setEditing(false);
    setEditForm(makeEditForm(d));
    setEditCustom(Object.fromEntries((d.custom || []).map((c) => [c.field_id, c.value || ''])));
    setEditNote('');
  }
  async function reloadDetail() {
    if (!detail) return;
    const d = await api('/employees/' + detail.id);
    setDetail(d);
    setEditCustom(Object.fromEntries((d.custom || []).map((c) => [c.field_id, c.value || ''])));
  }

  async function createEmployee(e) {
    e.preventDefault();
    try {
      await api('/employees', { method: 'POST', body: { ...form, custom: customVals } });
      setShowAdd(false); setForm(EMPTY); setCustomVals({});
      toast(t('saved')); load();
    } catch (e) { toast(e.message, true); }
  }

  async function saveEdit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/employees/' + detail.id, { method: 'PATCH', body: { ...editForm, custom: editCustom, note: editNote || undefined } });
      await reloadDetail(); await load();
      setEditing(false); setEditNote('');
      toast(t('savedProfile'));
    } catch (e) { toast(e.message, true); }
    finally { setSaving(false); }
  }

  async function deleteEmployee() {
    if (!confirm(t('confirmTrashEmployee'))) return;
    try {
      await api('/employees/' + detail.id, { method: 'DELETE' });
      setDetail(null); load(); toast(t('moveToTrash'));
    } catch (e) { toast(e.message, true); }
  }
  async function deleteOrg(kind, id) {
    if (!confirm(t('confirmDelete'))) return;
    try { await api(`/${kind}/${id}`, { method: 'DELETE' }); await loadMeta(); toast(t('moveToTrash')); }
    catch (e) { toast(e.message, true); }
  }

  async function patchStatus(next) {
    try {
      await api('/employees/' + detail.id, { method: 'PATCH', body: { status: next } });
      await reloadDetail(); await load(); toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }

  async function uploadImage(field, file, maxDim) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('Please choose an image file.', true); return; }
    if (file.size > 8 * 1024 * 1024) { toast('Image is too large (max 8 MB).', true); return; }
    try {
      const dataUrl = await fileToImageDataUrl(file, maxDim);
      if (dataUrl.length > 3000000) { toast('Image is too large after resizing. Choose a smaller image.', true); return; }
      await api('/employees/' + detail.id, { method: 'PATCH', body: { [field]: dataUrl } });
      await reloadDetail(); await load(); toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }

  async function toggleTask(task) {
    await api(`/onboarding-tasks/${task.id}`, { method: 'PATCH', body: { done: !task.done } });
    reloadDetail();
  }
  async function onDocFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('File is too large (max 2 MB).', true); e.target.value = ''; return; }
    try {
      const url = await readFileDataUrl(file);
      setDoc((prev) => ({ ...prev, file_name: file.name, file_url: url, title: prev.title || file.name }));
    } catch (err) { toast(err.message, true); }
    e.target.value = '';
  }
  async function addDoc(e) {
    e.preventDefault();
    try {
      await api(`/employees/${detail.id}/documents`, { method: 'POST', body: doc });
      setDoc({ title: '', file_name: '', file_url: '' }); reloadDetail(); toast(t('saved'));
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

  const grossMinor = detail ? ['basic_salary_minor', 'house_rent_minor', 'medical_minor', 'transport_minor', 'other_allowance_minor'].reduce((s, k) => s + Number(detail[k] || 0), 0) : 0;

  return (
    <>
      <PageHead
        title={t('employees')}
        subtitle={`${fmtNum(rows.length)} ${t('employees')}`}
        actions={<>
          {canManage && <button className="btn" onClick={exportEmployees}>⬇ CSV</button>}
          {canManage && <button className="btn" onClick={() => { setImportResult(null); setShowImport(true); }}>⬆ {t('importCsv')}</button>}
          <button className="btn" onClick={() => setShowOrg(true)}>{t('manageOrg')}</button>
          <button className="btn" onClick={() => setShowHistory(true)}>{t('employeeHistory')}</button>
          <button className="btn" onClick={() => setShowCustom(true)}>{t('customFields')}</button>
          <button className="btn primary" onClick={() => setShowAdd(true)}>+ {t('addEmployee')}</button>
        </>}
      />
      {canManage && probations.length > 0 && (
        <div className="card" style={{ marginBottom: 14, borderLeft: '4px solid var(--amber, #d97706)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <b>⏳ {t('probationReminders')} ({probations.length})</b>
            <span className="tiny muted">{t('probationNote')}</span>
          </div>
          <div className="pill-row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            {probations.map((p) => (
              <span key={p.id} className={`badge ${p.due ? 'b-amber' : 'b-grey'}`} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                {p.name}{p.probation_end ? ` · ${p.probation_end}` : ''}{p.days_left !== null ? ` (${p.days_left >= 0 ? p.days_left + 'd' : Math.abs(p.days_left) + 'd ' + t('overdue')})` : ''}
                <button className="btn small approve" onClick={() => confirmProbation(p)}>{t('confirm')}</button>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="toolbar">
        <input placeholder={t('search')} value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 200 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t('allStatuses')}</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="">{t('allDepartments')}</option>
          {meta.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="">{t('allBranches')}</option>
          {meta.branches.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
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
                <td>
                  <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}>
                    <span className="mini-avatar">{r.photo_url ? <img src={r.photo_url} alt="" /> : initialsOf(r.name)}</span>
                    <div><b>{r.name}</b><div className="tiny muted">{r.email}</div></div>
                  </div>
                </td>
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
              <OrgSelect t={t} label={t('branch')} value={form.branch_id} onChange={set('branch_id')} options={meta.branches}
                onAdd={() => quickAddOrg('branches', 'newBranch', (id) => setForm((p) => ({ ...p, branch_id: id })))} />
              <OrgSelect t={t} label={t('department')} value={form.department_id} onChange={set('department_id')} options={meta.departments}
                onAdd={() => quickAddOrg('departments', 'newDepartment', (id) => setForm((p) => ({ ...p, department_id: id })))} />
              <OrgSelect t={t} label={t('designation')} value={form.designation_id} onChange={set('designation_id')} options={meta.designations}
                onAdd={() => quickAddOrg('designations', 'newDesignation', (id) => setForm((p) => ({ ...p, designation_id: id })))} />
            </div>
            <div className="row3">
              <div className="field"><label>{t('phone')}</label><input value={form.phone} onChange={set('phone')} /></div>
              <div className="field"><label>{t('dob')}</label><input type="date" value={form.date_of_birth} onChange={set('date_of_birth')} /></div>
              <div className="field"><label>{t('joiningDate')}</label><input type="date" value={form.joining_date} onChange={set('joining_date')} /></div>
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
              <div className="field"><label>{t('emergencyContact')}</label><input value={form.emergency_contact} onChange={set('emergency_contact')} /></div>
              <div className="field"><label>{t('bloodGroup')}</label>
                <select value={form.blood_group} onChange={set('blood_group')}><option value="">-</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
              </div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('emergencyName')}</label><input value={form.emergency_name} onChange={set('emergency_name')} /></div>
              <div className="field"><label>{t('emergencyRelation')}</label><input value={form.emergency_relation} onChange={set('emergency_relation')} /></div>
              <div className="field"><label>{t('nidNumber')}</label><input value={form.nid_number} onChange={set('nid_number')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('address')}</label><input value={form.address} onChange={set('address')} /></div>
              <div className="field"><label>{t('permanentEmp')}</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                  <input type="checkbox" checked={!!form.permanent} onChange={set('permanent')} style={{ width: 'auto' }} />
                  {t('permanentEmp')}
                </label>
              </div>
              {isOwner && (
                <div className="field"><label>{t('autoApproveExpenses')}</label>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                    <input type="checkbox" checked={!!form.expense_auto_approve} onChange={set('expense_auto_approve')} style={{ width: 'auto' }} />
                    {t('autoApproved')}
                  </label>
                </div>
              )}
            </div>
            <div className="row3">
              <div className="field"><label>{t('createLogin')}</label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                  <input type="checkbox" checked={form.create_login} onChange={set('create_login')} style={{ width: 'auto' }} />
                  <input type="text" placeholder={t('loginPassword')} value={form.login_password} onChange={set('login_password')} disabled={!form.create_login} style={{ flex: 1 }} />
                </label>
              </div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('basic')} (৳)</label><input type="number" value={form.basic_salary} onChange={set('basic_salary')} /></div>
              <div className="field"><label>{t('houseRent')} (৳)</label><input type="number" value={form.house_rent} onChange={set('house_rent')} /></div>
              <div className="field"><label>{t('medical')} (৳)</label><input type="number" value={form.medical} onChange={set('medical')} /></div>
            </div>
            <div className="row3">
              <div className="field"><label>{t('transport')} (৳)</label><input type="number" value={form.transport} onChange={set('transport')} /></div>
              <div className="field"><label>{t('otherAllowance')} (৳)</label><input type="number" value={form.other_allowance} onChange={set('other_allowance')} /></div>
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

      {showOrg && (
        <Modal title={t('manageOrg')} onClose={() => setShowOrg(false)} wide>
          <p className="sub" style={{ marginTop: 0 }}>{t('orgManageHint')}</p>
          {[['branches', 'branches', 'newBranch', 'addBranch', meta.branches], ['departments', 'departments', 'newDepartment', 'addDept', meta.departments], ['designations', 'designations', 'newDesignation', 'addDesig', meta.designations]].map(([kind, listKey, promptKey, addKey, list]) => (
            <div className="profile-section" key={kind}>
              <h4>{t(listKey)} ({list.length})</h4>
              <div className="pill-row" style={{ marginBottom: 10 }}>
                {list.length === 0 && <span className="tiny muted">{t('noData')}</span>}
                {list.map((d) => (
                  <span key={d.id} className="badge b-grey" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                    {d.name}
                    <button type="button" title={t('moveToTrash')} onClick={() => deleteOrg(kind, d.id)} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'inherit', padding: 0, lineHeight: 1 }}>✕</button>
                  </span>
                ))}
              </div>
              <button type="button" className="btn small" onClick={() => quickAddOrg(kind, promptKey, () => {})}>+ {t(addKey)}</button>
            </div>
          ))}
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

      {showHistory && (
        <Modal title={t('employeeHistory')} onClose={() => setShowHistory(false)} wide>
          <div className="toolbar">
            <select value={historyKind} onChange={(e) => setHistoryKind(e.target.value)}>
              <option value="">{t('allChanges')}</option>
              <option value="promotion">{t('promotion')}</option>
              <option value="transfer">{t('transfer')}</option>
              <option value="resignation">{t('resignation')}</option>
            </select>
          </div>
          {historyRows.length === 0 ? <div className="empty">{t('noData')}</div> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>{t('employee')}</th><th>{t('type')}</th><th>{t('details')}</th><th>{t('date')}</th><th>{t('note')}</th></tr></thead>
                <tbody>
                  {historyRows.map((h) => (
                    <tr key={h.id}>
                      <td><b>{h.employee_name}</b> <span className="tiny muted">{h.employee_code}</span></td>
                      <td><span className={`badge ${h.kind === 'resignation' ? 'b-red' : h.kind === 'promotion' ? 'b-green' : h.kind === 'transfer' ? 'b-blue' : 'b-grey'}`}>{kindLabel(t, h.kind)}</span></td>
                      <td style={{ fontSize: 13.5 }}>{historyLine(h)}</td>
                      <td className="mono">{h.effective_date || (h.created_at || '').slice(0, 10)}</td>
                      <td className="tiny muted">{h.kind === 'promotion' || h.kind === 'transfer' ? (h.note || '') : ''}{h.kind === 'promotion' || h.kind === 'transfer' ? (h.created_by_name ? ` · ${h.created_by_name}` : '') : (h.created_by_name || '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {detail && (
        <Modal title={`${detail.name} · ${detail.code}`} onClose={() => setDetail(null)} wide>
          <div className="tabs">
            {['profile', 'documents', 'onboardingTasks', 'finalSettlement'].map((k) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); if (k === 'finalSettlement' && !settlement) loadSettlement(); }}>{t(k)}</button>
            ))}
          </div>

          <div className="profile-head">
            <div className="profile-avatar">
              {detail.photo_url ? <img src={detail.photo_url} alt={detail.name} /> : initialsOf(detail.name)}
            </div>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <div className="profile-name">{detail.name}</div>
              <div className="profile-meta">
                {[detail.designation_name, detail.department_name, detail.branch_name].filter(Boolean).join(' · ') || '—'}
              </div>
              <div className="pill-row" style={{ marginTop: 8 }}>
                <StatusBadge status={detail.status} />
                <span className="badge b-grey">{detail.code}</span>
                {detail.employment_type && <span className="badge b-grey">{t(detail.employment_type === 'full_time' ? 'fullTime' : detail.employment_type === 'part_time' ? 'partTime' : detail.employment_type === 'contract' ? 'contract' : 'intern')}</span>}
              </div>
            </div>
            <div className="pill-row" style={{ marginLeft: 'auto' }}>
              <label className="btn small file-btn">📷 {detail.photo_url ? t('replace') : t('uploadPhoto')}
                <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadImage('photo_url', f, 400); }} />
              </label>
              {detail.photo_url && (
                <button className="btn small" onClick={() => downloadDataUrl(detail.photo_url, `${detail.code}-photo.jpg`)}>⬇ {t('download')}</button>
              )}
              <button className="btn small" onClick={() => setEditing(!editing)}>{editing ? t('cancel') : '✎ ' + t('editProfile')}</button>
            </div>
          </div>
          <div className="pill-row" style={{ marginBottom: 14 }}>
            {detail.status === 'Active' && <button className="btn small" onClick={() => patchStatus('Inactive')}>{t('deactivate')}</button>}
            {detail.status !== 'Active' && <button className="btn small" onClick={() => patchStatus('Active')}>{t('activateEmp')}</button>}
            {detail.status !== 'Resigned' && <button className="btn small reject" onClick={resign}>{t('resign')}</button>}
            <button className="btn small reject" style={{ marginLeft: 'auto' }} onClick={deleteEmployee}>🗑 {t('deleteEmployee')}</button>
          </div>

          {tab === 'profile' && !editing && (
            <>
              <div className="grid cols2e" style={{ marginBottom: 0 }}>
                <div className="profile-section">
                  <h4>{t('personalInfo')}</h4>
                  <div className="kv-grid">
                    <div className="kv"><span>{t('email')}</span><b>{detail.email || '—'}</b></div>
                    <div className="kv"><span>{t('phone')}</span><b>{detail.phone || '—'}</b></div>
                    <div className="kv"><span>{t('dob')}</span><b>{detail.date_of_birth || '—'}</b></div>
                    <div className="kv"><span>{t('nidNumber')}</span><b>{detail.nid_number || '—'}</b></div>
                    <div className="kv"><span>{t('bloodGroup')}</span><b>{detail.blood_group || '—'}</b></div>
                    <div className="kv"><span>{t('emergencyContact')}</span><b>{detail.emergency_contact || '—'}{detail.emergency_relation ? ` (${detail.emergency_relation})` : ''}</b></div>
                    <div className="kv"><span>{t('emergencyName')}</span><b>{detail.emergency_name || '—'}</b></div>
                    <div className="kv"><span>{t('address')}</span><b>{detail.address || '—'}</b></div>
                    <div className="kv"><span>{t('permanentEmp')}</span><b>{detail.permanent ? t('active') : t('inactiveOnly')}</b></div>
                  </div>
                </div>
                <div className="profile-section">
                  <h4>{t('jobInfo')}</h4>
                  <div className="kv-grid">
                    <div className="kv"><span>{t('branch')}</span><b>{detail.branch_name || '—'}</b></div>
                    <div className="kv"><span>{t('department')}</span><b>{detail.department_name || '—'}</b></div>
                    <div className="kv"><span>{t('designation')}</span><b>{detail.designation_name || '—'}</b></div>
                    <div className="kv"><span>{t('shift')}</span><b>{detail.shift_name || '—'}</b></div>
                    <div className="kv"><span>{t('joiningDate')}</span><b>{detail.joining_date || '—'}</b></div>
                    <div className="kv"><span>{t('statusLabel')}</span><b>{detail.status}</b></div>
                  </div>
                </div>
              </div>
              <div className="grid cols2e" style={{ marginBottom: 0 }}>
                <div className="profile-section">
                  <h4>{t('salaryInfo')}</h4>
                  <div className="kv-grid">
                    <div className="kv"><span>{t('basic')}</span><b>{fmtMoney(detail.basic_salary_minor)}</b></div>
                    <div className="kv"><span>{t('houseRent')}</span><b>{fmtMoney(detail.house_rent_minor)}</b></div>
                    <div className="kv"><span>{t('medical')}</span><b>{fmtMoney(detail.medical_minor)}</b></div>
                    <div className="kv"><span>{t('transport')}</span><b>{fmtMoney(detail.transport_minor)}</b></div>
                    <div className="kv"><span>{t('otherAllowance')}</span><b>{fmtMoney(detail.other_allowance_minor)}</b></div>
                    <div className="kv"><span>{t('gross')}</span><b>{fmtMoney(grossMinor)}</b></div>
                  </div>
                </div>
                <div className="profile-section">
                  <h4>{t('bankInfo')}</h4>
                  <div className="kv-grid">
                    <div className="kv"><span>{t('bankAccount')}</span><b>{detail.bank_account || '—'}</b></div>
                    <div className="kv"><span>{t('bkashNumber')}</span><b>{detail.bkash_number || '—'}</b></div>
                  </div>
                </div>
              </div>

              <div className="profile-section">
                <h4>{t('nid')}</h4>
                <div className="id-grid">
                  {[['nid_front_url', 'nidFront'], ['nid_back_url', 'nidBack']].map(([field, labelKey]) => (
                    <div className="id-box" key={field}>
                      <b style={{ fontSize: 13 }}>{t(labelKey)}</b>
                      {detail[field] ? <img src={detail[field]} alt={t(labelKey)} /> : <div className="ph">{t('noPhoto')}</div>}
                      <div className="pill-row">
                        <label className="btn small file-btn">{detail[field] ? t('replace') : t('upload')}
                          <input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; uploadImage(field, f, 1400); }} />
                        </label>
                        {detail[field] && (
                          <button className="btn small" onClick={() => downloadDataUrl(detail[field], `${detail.code}-${field === 'nid_front_url' ? 'nid-front' : 'nid-back'}.jpg`)}>⬇ {t('download')}</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {detail.custom?.length > 0 && (
                <div className="profile-section">
                  <h4>{t('customFields')}</h4>
                  <div className="kv-grid">
                    {detail.custom.map((c) => <div className="kv" key={c.field_id}><span>{c.label}</span><b>{c.value || '—'}</b></div>)}
                  </div>
                </div>
              )}

              <div className="profile-section">
                <h4>{t('changeHistory')}</h4>
                {(detail.career || []).length === 0 ? <div className="tiny muted">{t('noData')}</div> : (detail.career || []).map((h) => (
                  <div key={h.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '5px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
                    <span className={`badge ${h.kind === 'resignation' ? 'b-red' : h.kind === 'promotion' ? 'b-green' : h.kind === 'transfer' ? 'b-blue' : 'b-grey'}`}>{kindLabel(t, h.kind)}</span>
                    <span style={{ flex: 1 }}>{historyLine(h)}{h.kind !== 'promotion' && h.kind !== 'transfer' && h.created_by_name ? ` · ${h.created_by_name}` : ''}</span>
                    <span className="tiny muted mono">{h.effective_date || (h.created_at || '').slice(0, 10)}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'profile' && editing && (
            <form onSubmit={saveEdit}>
              <div className="profile-section">
                <h4>{t('personalInfo')}</h4>
                <div className="row3">
                  <div className="field"><label>{t('name')} *</label><input required value={editForm.name} onChange={setE('name')} /></div>
                  <div className="field"><label>{t('code')}</label><input value={editForm.code} onChange={setE('code')} /></div>
                  <div className="field"><label>{t('email')}</label><input type="email" value={editForm.email} onChange={setE('email')} /></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('phone')}</label><input value={editForm.phone} onChange={setE('phone')} /></div>
                  <div className="field"><label>{t('dob')}</label><input type="date" value={editForm.date_of_birth} onChange={setE('date_of_birth')} /></div>
                  <div className="field"><label>{t('nidNumber')}</label><input value={editForm.nid_number} onChange={setE('nid_number')} /></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('emergencyContact')}</label><input value={editForm.emergency_contact} onChange={setE('emergency_contact')} /></div>
                  <div className="field"><label>{t('emergencyName')}</label><input value={editForm.emergency_name} onChange={setE('emergency_name')} /></div>
                  <div className="field"><label>{t('emergencyRelation')}</label><input value={editForm.emergency_relation} onChange={setE('emergency_relation')} /></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('bloodGroup')}</label>
                    <select value={editForm.blood_group} onChange={setE('blood_group')}><option value="">-</option>{BLOOD_GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
                  </div>
                  <div className="field" style={{ gridColumn: 'span 2' }}><label>{t('address')}</label><input value={editForm.address} onChange={setE('address')} /></div>
                </div>
              </div>
              <div className="profile-section">
                <h4>{t('jobInfo')}</h4>
                <p className="tiny muted" style={{ marginTop: -6 }}>{t('profileHint')}</p>
                <div className="row3">
                  <OrgSelect t={t} label={t('branch')} value={editForm.branch_id} onChange={setE('branch_id')} options={meta.branches}
                    onAdd={() => quickAddOrg('branches', 'newBranch', (id) => setEditForm((p) => ({ ...p, branch_id: id })))} />
                  <OrgSelect t={t} label={t('department')} value={editForm.department_id} onChange={setE('department_id')} options={meta.departments}
                    onAdd={() => quickAddOrg('departments', 'newDepartment', (id) => setEditForm((p) => ({ ...p, department_id: id })))} />
                  <OrgSelect t={t} label={t('designation')} value={editForm.designation_id} onChange={setE('designation_id')} options={meta.designations}
                    onAdd={() => quickAddOrg('designations', 'newDesignation', (id) => setEditForm((p) => ({ ...p, designation_id: id })))} />
                </div>
                <div className="row3">
                  <div className="field"><label>{t('shift')}</label><select value={editForm.shift_id} onChange={setE('shift_id')}><option value="">-</option>{meta.shifts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
                  <div className="field"><label>{t('joiningDate')}</label><input type="date" value={editForm.joining_date} onChange={setE('joining_date')} /></div>
                  <div className="field"><label>{t('employmentType')}</label><select value={editForm.employment_type} onChange={setE('employment_type')}>
                    <option value="full_time">{t('fullTime')}</option><option value="part_time">{t('partTime')}</option>
                    <option value="contract">{t('contract')}</option><option value="intern">{t('intern')}</option>
                  </select></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('statusLabel')}</label><select value={editForm.status} onChange={setE('status')}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select></div>
                  <div className="field"><label>{t('permanentEmp')}</label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                      <input type="checkbox" checked={!!editForm.permanent} onChange={(e) => setEditForm({ ...editForm, permanent: e.target.checked })} style={{ width: 'auto' }} />
                      {t('permanentEmp')}
                    </label>
                  </div>
                  {isOwner && (
                    <div className="field"><label>{t('autoApproveExpenses')}</label>
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                        <input type="checkbox" checked={!!editForm.expense_auto_approve} onChange={(e) => setEditForm({ ...editForm, expense_auto_approve: e.target.checked })} style={{ width: 'auto' }} />
                        {t('autoApproved')}
                      </label>
                    </div>
                  )}
                </div>
                <div className="row3">
                  <div className="field" style={{ gridColumn: 'span 3' }}><label>{t('editHint')}</label><input value={editNote} onChange={(e) => setEditNote(e.target.value)} /></div>
                </div>
              </div>
              <div className="profile-section">
                <h4>{t('salaryInfo')}</h4>
                <div className="row3">
                  <div className="field"><label>{t('basic')} (৳)</label><input type="number" value={editForm.basic_salary} onChange={setE('basic_salary')} /></div>
                  <div className="field"><label>{t('houseRent')} (৳)</label><input type="number" value={editForm.house_rent} onChange={setE('house_rent')} /></div>
                  <div className="field"><label>{t('medical')} (৳)</label><input type="number" value={editForm.medical} onChange={setE('medical')} /></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('transport')} (৳)</label><input type="number" value={editForm.transport} onChange={setE('transport')} /></div>
                  <div className="field"><label>{t('otherAllowance')} (৳)</label><input type="number" value={editForm.other_allowance} onChange={setE('other_allowance')} /></div>
                  <div className="field"><label>{t('bkashNumber')}</label><input value={editForm.bkash_number} onChange={setE('bkash_number')} /></div>
                </div>
                <div className="row3">
                  <div className="field"><label>{t('bankAccount')}</label><input value={editForm.bank_account} onChange={setE('bank_account')} /></div>
                </div>
                {customFields.length > 0 && (
                  <div className="row3">
                    {customFields.map((f) => (
                      <div className="field" key={f.id}>
                        <label>{f.label}{f.required ? ' *' : ''}</label>
                        <input value={editCustom[f.id] || ''} onChange={(e) => setEditCustom({ ...editCustom, [f.id]: e.target.value })} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="pill-row" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={() => { setEditing(false); setEditNote(''); setEditForm(makeEditForm(detail)); }}>{t('cancel')}</button>
                <button className="btn primary" disabled={saving}>{saving ? '...' : t('save')}</button>
              </div>
            </form>
          )}

          {tab === 'documents' && (
            <>
              {detail.documents.map((d) => (
                <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                  <div style={{ flex: 1 }}>
                    <b>{d.title}</b> <span className="tiny muted">{d.file_name}</span>
                  </div>
                  {d.file_url && (
                    <button className="btn small" onClick={() => downloadDataUrl(d.file_url, d.file_name || d.title)}>⬇ {t('download')}</button>
                  )}
                </div>
              ))}
              {detail.documents.length === 0 && <div className="empty">{t('noData')}</div>}
              <form onSubmit={addDoc} style={{ marginTop: 12 }}>
                <div className="row2">
                  <div className="field"><label>{t('docTitle')}</label><input required value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} /></div>
                  <div className="field"><label>{t('fileName')}</label><input type="file" onChange={onDocFile} /></div>
                </div>
                {doc.file_name && <div className="tiny muted" style={{ marginBottom: 8 }}>{doc.file_name}</div>}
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
      {showImport && (
        <Modal title={t('importCsv')} onClose={() => setShowImport(false)} wide footer={<>
          <button className="btn" onClick={() => setShowImport(false)}>{t('close')}</button>
          <button className="btn primary" form="importEmpForm" disabled={importBusy || !importCsv.trim()}>{importBusy ? '...' : t('importCsv')}</button>
        </>}>
          <form id="importEmpForm" onSubmit={importEmployees}>
            <div className="field">
              <label>{t('csvFile')}</label>
              <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setImportCsv(await f.text()); }} />
            </div>
            <div className="field">
              <label>{t('csvPaste')}</label>
              <textarea rows={7} value={importCsv} onChange={(e) => setImportCsv(e.target.value)} placeholder={'name,email,phone,department,designation,branch,basic_salary\nKarim Ahmed,karim@shunnohrm.com,01712345678,Developer,Developer,Head Office,50000'} style={{ width: '100%', border: '1px solid var(--line)', borderRadius: 8, padding: 8, fontFamily: 'monospace', fontSize: 12.5 }} />
            </div>
            <div className="tiny muted">{t('csvHint')}</div>
            {importResult && (
              <div style={{ marginTop: 10 }}>
                <div className="badge b-green">{t('imported')}: {importResult.created}</div>
                {importResult.skipped?.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    {importResult.skipped.map((s, i) => <div key={i} className="tiny" style={{ color: 'var(--red, #b91c1c)' }}>{t('row')} {s.row}{s.name ? ` (${s.name})` : ''}: {s.reason}</div>)}
                  </div>
                )}
              </div>
            )}
          </form>
        </Modal>
      )}
    </>
  );
}
