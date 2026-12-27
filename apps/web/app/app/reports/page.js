'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

const DATASETS = {
  employee: ['code', 'name', 'email', 'phone', 'department_name', 'designation_name', 'branch_name', 'joining_date', 'employment_type', 'status', 'basic_salary_minor'],
  attendance: ['date', 'employee_name', 'employee_code', 'status', 'method', 'check_in', 'check_out', 'late_minutes', 'wfh', 'note'],
  leave: ['employee_name', 'leave_type_name', 'from_date', 'to_date', 'days', 'status', 'reason'],
  payroll: ['month', 'employee_name', 'employee_code', 'basic', 'house_rent', 'medical', 'transport', 'other_allowance', 'overtime', 'monthly_bonus', 'gross', 'absent_deduction', 'advance_deduction', 'loan_deduction', 'tax', 'pf_employee', 'other_deduction', 'net'],
};

export default function ReportsPage() {
  const { t, fmtMoney } = useT();
  const toast = useToast();
  const [type, setType] = useState('employee');
  const [cols, setCols] = useState(DATASETS.employee);
  const [filter, setFilter] = useState({ status: '', month: '', departmentId: '' });
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState('asc');
  const [result, setResult] = useState(null);
  const [saved, setSaved] = useState([]);
  const [saveName, setSaveName] = useState('');
  const [depts, setDepts] = useState([]);
  const [taxYear, setTaxYear] = useState(String(new Date().getFullYear()));
  const [tax, setTax] = useState(null);

  useEffect(() => { api('/saved-reports').then(setSaved); api('/departments').then(setDepts).catch(() => {}); }, []);
  function chooseType(v) { setType(v); setCols(DATASETS[v]); setResult(null); setFilter({ status: '', month: '', departmentId: '' }); }

  function toggleCol(c) { setCols((prev) => prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]); }

  async function run(cfg) {
    const config = cfg || { type, columns: cols, filters: filter, sort: sortCol ? { column: sortCol, dir: sortDir } : null };
    try { setResult(await api('/reports/run', { method: 'POST', body: config })); }
    catch (e) { toast(e.message, true); }
  }
  async function save() {
    if (!saveName) { toast(t('reportType'), true); return; }
    try {
      await api('/saved-reports', { method: 'POST', body: { name: saveName, config: { type, columns: cols, filters: filter, sort: sortCol ? { column: sortCol, dir: sortDir } : null } } });
      setSaveName(''); setSaved(await api('/saved-reports')); toast(t('saved'));
    } catch (e) { toast(e.message, true); }
  }
  async function loadSaved(s) {
    const cfg = JSON.parse(s.config_json);
    setType(cfg.type); setCols(cfg.columns); setFilter(cfg.filters || {}); setSortCol(cfg.sort?.column || ''); setSortDir(cfg.sort?.dir || 'asc');
    run(cfg);
  }
  async function delSaved(id) { await api('/saved-reports/' + id, { method: 'DELETE' }); setSaved(await api('/saved-reports')); }
  async function loadTax() {
    try { setTax(await api('/payroll/tax-certificate?year=' + taxYear)); }
    catch (e) { toast(e.message, true); }
  }
  function exportCsv() {
    if (!result) return;
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const body = [result.columns.join(','), ...result.rows.map((r) => result.columns.map((c) => esc(r[c])).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `report-${type}.csv`; a.click();
  }

  return (
    <>
      <PageHead title={t('reports')} subtitle={t('customReport')} />
      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <div className="row2">
            <div className="field"><label>{t('reportType')}</label>
              <select value={type} onChange={(e) => chooseType(e.target.value)}>
                {Object.keys(DATASETS).map((k) => <option key={k} value={k}>{t(k) || k}</option>)}
              </select>
            </div>
            <div className="field"><label>{t('month')}</label><input type="month" value={filter.month} onChange={(e) => setFilter({ ...filter, month: e.target.value })} disabled={type === 'employee'} /></div>
          </div>
          {type === 'employee' && (
            <div className="row2">
              <div className="field"><label>{t('status')}</label><select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}><option value="">{t('all')}</option>{['Active', 'Inactive', 'Resigned'].map((s) => <option key={s}>{s}</option>)}</select></div>
              <div className="field"><label>{t('department')}</label><select value={filter.departmentId} onChange={(e) => setFilter({ ...filter, departmentId: e.target.value })}><option value="">{t('all')}</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            </div>
          )}
          {type !== 'employee' && type !== 'payroll' && (
            <div className="field"><label>{t('status')}</label><select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}><option value="">{t('all')}</option>{['Pending', 'Approved', 'Rejected', 'Present', 'Absent', 'Leave'].map((s) => <option key={s}>{s}</option>)}</select></div>
          )}
          <div className="row2">
            <div className="field"><label>{t('sortBy')}</label><select value={sortCol} onChange={(e) => setSortCol(e.target.value)}><option value="">-</option>{cols.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="field"><label>&nbsp;</label><select value={sortDir} onChange={(e) => setSortDir(e.target.value)}><option value="asc">ASC</option><option value="desc">DESC</option></select></div>
          </div>
        </div>
        <div className="card">
          <h3>{t('columns')}</h3>
          <div className="pill-row" style={{ marginTop: 10 }}>
            {DATASETS[type].map((c) => (
              <button key={c} className={`btn small ${cols.includes(c) ? 'primary' : ''}`} onClick={() => toggleCol(c)}>{c}</button>
            ))}
          </div>
          <div className="pill-row" style={{ marginTop: 14, alignItems: 'center' }}>
            <button className="btn primary" onClick={() => run()}>{t('runReport')}</button>
            {result && <button className="btn" onClick={exportCsv}>{t('export')} CSV</button>}
          </div>
          <div className="pill-row" style={{ marginTop: 10 }}>
            <input placeholder={t('saveReport')} value={saveName} onChange={(e) => setSaveName(e.target.value)} style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '7px 10px', flex: 1 }} />
            <button className="btn small" onClick={save}>{t('save')}</button>
          </div>
        </div>
      </div>
      {saved.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>{t('savedReports')}</h3>
          <div className="pill-row" style={{ marginTop: 8 }}>
            {saved.map((s) => (
              <span key={s.id} className="pill-row" style={{ alignItems: 'center', gap: 4 }}>
                <button className="btn small" onClick={() => loadSaved(s)}>{s.name}</button>
                <button className="btn small reject" onClick={() => delSaved(s.id)}>✕</button>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div><h3 style={{ margin: 0 }}>{t('taxCertificate')}</h3><div className="tiny muted">{t('taxCertificateNote')}</div></div>
          <div className="pill-row">
            <input type="number" value={taxYear} onChange={(e) => setTaxYear(e.target.value)} style={{ width: 90, border: '1px solid var(--line)', borderRadius: 8, padding: '7px 10px' }} />
            <button className="btn primary small" onClick={loadTax}>{t('runReport')}</button>
            {tax && <button className="btn small" onClick={() => window.print()}>{t('print')}</button>}
          </div>
        </div>
        {tax && (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <div className="tiny muted" style={{ marginBottom: 6 }}>{tax.company?.name} · {tax.year}</div>
            <table>
              <thead><tr><th>{t('code')}</th><th>{t('employee')}</th><th>{t('designation')}</th><th className="right">{t('monthsPaid')}</th><th className="right">{t('gross')}</th><th className="right">{t('tax')}</th><th className="right">{t('pf')}</th><th className="right">{t('netPay')}</th></tr></thead>
              <tbody>
                {tax.rows.map((r) => (
                  <tr key={r.employee_id}>
                    <td className="mono">{r.code}</td><td><b>{r.name}</b></td><td>{r.designation_name || '-'}</td>
                    <td className="right mono">{r.months}</td><td className="right mono">{fmtMoney(r.gross)}</td><td className="right mono">{fmtMoney(r.tax)}</td><td className="right mono">{fmtMoney(r.pf)}</td><td className="right mono">{fmtMoney(r.net)}</td>
                  </tr>
                ))}
                {tax.rows.length === 0 && <tr><td colSpan={8} className="empty">{t('noData')}</td></tr>}
                {tax.rows.length > 0 && <tr><td colSpan={4}><b>{t('total')}</b></td><td className="right mono"><b>{fmtMoney(tax.totals.gross)}</b></td><td className="right mono"><b>{fmtMoney(tax.totals.tax)}</b></td><td className="right mono"><b>{fmtMoney(tax.totals.pf)}</b></td><td className="right mono"><b>{fmtMoney(tax.totals.net)}</b></td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {result && (
        <div className="card table-wrap">
          <div className="toolbar" style={{ marginBottom: 8 }}><h3 style={{ fontSize: 16 }}>{result.rowCount} {t('rows')}</h3></div>
          <table>
            <thead><tr>{result.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {result.rows.map((r, i) => <tr key={i}>{result.columns.map((c) => <td key={c} className="mono">{r[c] === null || r[c] === undefined ? '' : String(r[c])}</td>)}</tr>)}
              {result.rows.length === 0 && <tr><td colSpan={result.columns.length} className="empty">{t('noData')}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
