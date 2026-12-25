'use client';

import { useEffect, useState } from 'react';
import { api, apiBase, getToken, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, Modal, StatusBadge, useToast } from '@/components/ui';

function PayslipModal({ itemId, onClose }) {
  const { t, fmtMoney } = useT();
  const [data, setData] = useState(null);
  useEffect(() => { api('/payroll/items/' + itemId).then(setData).catch(() => {}); }, [itemId]);
  if (!data) return <Modal title={t('payslip')} onClose={onClose}><div className="empty">...</div></Modal>;
  const { item, run, company, profile, details } = data;
  const earn = [
    ['basic', item.basic], ['houseRent', item.house_rent], ['medical', item.medical], ['transport', item.transport],
    ['otherAllowance', item.other_allowance], ['overtime', item.overtime], ['festivalBonus', item.festival_bonus], ['monthlyBonus', item.monthly_bonus],
  ];
  const ded = [
    ['absentDeduction', item.absent_deduction], ['advanceDeduction', item.advance_deduction], ['loanDeduction', item.loan_deduction],
    ['tax', item.tax], ['pf', item.pf_employee], ['otherDeduction', item.other_deduction],
  ];
  return (
    <Modal title={`${t('payslip')} · ${run.month}`} onClose={onClose} wide footer={<button className="btn" onClick={() => window.print()}>Print</button>}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <h3>{profile?.name || company?.name}</h3>
          <div className="tiny muted">{profile?.address || ''}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="badge b-blue">{run.status}</div>
          <div className="tiny muted">{run.month}</div>
        </div>
      </div>
      <div className="row2">
        <div><b>{item.employee_name}</b><div className="tiny muted">{item.employee_code} · {item.designation_name || ''}</div></div>
        <div className="right tiny muted">Absent: {details.absentDays || 0} · Late: {details.lateDays || 0}</div>
      </div>
      <div className="row2" style={{ marginTop: 14 }}>
        <div>
          <h3 style={{ fontSize: 14 }}>{t('gross')}</h3>
          {earn.map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}><span>{t(k)}</span><span className="mono">{fmtMoney(v)}</span></div>)}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontWeight: 700 }}><span>{t('gross')}</span><span className="mono">{fmtMoney(item.gross)}</span></div>
        </div>
        <div>
          <h3 style={{ fontSize: 14 }}>{t('deductions')}</h3>
          {ded.filter(([, v]) => v > 0).map(([k, v]) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}><span>{t(k)}</span><span className="mono">-{fmtMoney(v)}</span></div>)}
          {details.lateDeduction > 0 && <div className="tiny muted">Includes late deduction: {fmtMoney(details.lateDeduction)}</div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontWeight: 700 }}><span>{t('deductions')}</span><span className="mono">-{fmtMoney(item.gross - item.net)}</span></div>
        </div>
      </div>
      <div style={{ marginTop: 14, padding: '12px 14px', background: 'var(--green-bg)', borderRadius: 10, display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800 }}>
        <span>{t('netPay')}</span><span className="mono">{fmtMoney(item.net)}</span>
      </div>
      {item.paid_at && <div className="tiny muted" style={{ marginTop: 8 }}>{t('paid')}: {new Date(item.paid_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })}</div>}
    </Modal>
  );
}

function AdminPayroll() {
  const { t, fmtMoney, fmtNum } = useT();
  const toast = useToast();
  const [runs, setRuns] = useState([]);
  const [run, setRun] = useState(null);
  const [month, setMonth] = useState(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()).slice(0, 7));
  const [budget, setBudget] = useState(null);
  const [emps, setEmps] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [loans, setLoans] = useState([]);
  const [section, setSection] = useState('payroll');
  const [slip, setSlip] = useState(null);
  const [edit, setEdit] = useState(null);
  const [editForm, setEditForm] = useState({ overtime: '', festival_bonus: '', other_deduction: '' });
  const [advForm, setAdvForm] = useState({ employee_id: '', amount: '', reason: '', month });
  const [loanForm, setLoanForm] = useState({ employee_id: '', principal: '', installment: '', reason: '' });

  async function loadRuns() {
    const r = await api('/payroll/runs');
    setRuns(r);
    if (r.length && !run) openRun(r[0].id);
  }
  async function openRun(id) { setRun(await api('/payroll/runs/' + id)); }
  async function loadExtras() {
    setBudget(await api('/bonuses/summary?month=' + month));
    setAdvances(await api('/advances'));
    setLoans(await api('/loans'));
  }
  useEffect(() => { loadRuns(); api('/employees').then(setEmps); }, []);
  useEffect(() => { loadExtras(); }, [month]);

  async function createRun() {
    try { const r = await api('/payroll/runs', { method: 'POST', body: { month } }); toast(t('saved')); await loadRuns(); openRun(r.id); }
    catch (e) { toast(e.message, true); }
  }
  async function action(path, body) {
    try { const r = await api(path, { method: 'POST', body: body || {} }); toast(t('saved')); await loadRuns(); openRun(r.id || run.id); }
    catch (e) { toast(e.message, true); }
  }
  async function download(kind) {
    const res = await fetch(`${apiBase()}/api/v1/payroll/export?runId=${run.id}&kind=${kind}`, { headers: { Authorization: `Bearer ${getToken()}` } });
    const blob = await res.blob();
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `salary-${kind}-${run.month}.csv`; a.click();
  }
  function openEdit(item) { setEdit(item); setEditForm({ overtime: item.overtime / 100, festival_bonus: item.festival_bonus / 100, other_deduction: item.other_deduction / 100 }); }
  async function saveEdit(e) {
    e.preventDefault();
    try { await api('/payroll/items/' + edit.id, { method: 'PATCH', body: editForm }); setEdit(null); toast(t('saved')); openRun(run.id); }
    catch (err) { toast(err.message, true); }
  }
  async function createAdvance(e) {
    e.preventDefault();
    try { await api('/advances', { method: 'POST', body: { ...advForm, employee_id: Number(advForm.employee_id) } }); setAdvForm({ employee_id: '', amount: '', reason: '', month }); toast(t('saved')); loadExtras(); }
    catch (err) { toast(err.message, true); }
  }
  async function createLoan(e) {
    e.preventDefault();
    try { await api('/loans', { method: 'POST', body: { ...loanForm, employee_id: Number(loanForm.employee_id) } }); setLoanForm({ employee_id: '', principal: '', installment: '', reason: '' }); toast(t('saved')); loadExtras(); }
    catch (err) { toast(err.message, true); }
  }

  const totals = run?.items?.reduce((a, i) => ({ gross: a.gross + i.gross, net: a.net + i.net, ded: a.ded + (i.gross - i.net) }), { gross: 0, net: 0, ded: 0 });

  return (
    <>
      <PageHead title={t('payroll')} actions={!run && <button className="btn primary" onClick={createRun}>+ {t('createRun')}</button>} />
      <div className="tabs">
        {['payroll', 'advanceSalary', 'loan'].map((s) => <button key={s} className={section === s ? 'on' : ''} onClick={() => setSection(s)}>{t(s)}</button>)}
      </div>

      {section === 'payroll' && (
        <>
          <div className="toolbar">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            <button className="btn primary small" onClick={createRun}>+ {t('createRun')}</button>
            <select value={run?.id || ''} onChange={(e) => openRun(Number(e.target.value))} style={{ marginLeft: 'auto' }}>
              {runs.map((r) => <option key={r.id} value={r.id}>{r.month} · {r.status}</option>)}
            </select>
          </div>
          {budget && (
            <div className="card" style={{ marginBottom: 14 }}>
              <h3>{t('budgetMonth')} ({budget.month})</h3>
              <div className="row3" style={{ marginTop: 10 }}>
                <div><div className="tiny muted">{t('budgetAllocated')}</div><b>{fmtMoney(budget.allocated_minor)}</b></div>
                <div><div className="tiny muted">{t('budgetSpent')}</div><b>{fmtMoney(budget.spent_minor)}</b></div>
                <div><div className="tiny muted">{t('budgetRemaining')}</div><b>{fmtMoney(budget.remaining_minor)}</b></div>
              </div>
            </div>
          )}
          {run && (
            <div className="card table-wrap">
              <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ fontSize: 17 }}>{run.month}</h3>
                <StatusBadge status={run.status} />
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {run.status === 'Draft' && <button className="btn small primary" onClick={() => action(`/payroll/runs/${run.id}/process`)}>{t('process')}</button>}
                  {run.status === 'Processed' && <button className="btn small primary" onClick={() => action(`/payroll/runs/${run.id}/pay`)}>{t('markPaid')}</button>}
                  <button className="btn small" onClick={() => download('bank')}>{t('exportBank')}</button>
                  <button className="btn small" onClick={() => download('bkash')}>{t('exportBkash')}</button>
                </div>
              </div>
              <div className="pill-row" style={{ marginBottom: 12 }}>
                <span className="badge b-grey">{t('gross')}: {fmtMoney(totals.gross)}</span>
                <span className="badge b-grey">{t('deductions')}: {fmtMoney(totals.ded)}</span>
                <span className="badge b-green">{t('netPay')}: {fmtMoney(totals.net)}</span>
              </div>
              <table>
                <thead><tr><th>{t('employee')}</th><th className="right">{t('basic')}</th><th className="right">{t('gross')}</th><th className="right">{t('deductions')}</th><th className="right">{t('netPay')}</th><th>{t('actions')}</th></tr></thead>
                <tbody>
                  {run.items.map((i) => (
                    <tr key={i.id}>
                      <td><b>{i.employee_name}</b> <span className="tiny muted">{i.employee_code}</span></td>
                      <td className="right mono">{fmtMoney(i.basic)}</td>
                      <td className="right mono">{fmtMoney(i.gross)}</td>
                      <td className="right mono">{fmtMoney(i.gross - i.net)}</td>
                      <td className="right mono"><b>{fmtMoney(i.net)}</b></td>
                      <td>
                        <div className="pill-row">
                          <button className="btn small" onClick={() => setSlip(i.id)}>{t('payslip')}</button>
                          {run.status !== 'Paid' && <button className="btn small" onClick={() => openEdit(i)}>{t('editItem')}</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {run.items.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {section === 'advanceSalary' && (
        <div className="grid cols2e">
          <div className="card">
            <h3>{t('requestAdvance')}</h3>
            <form onSubmit={createAdvance}>
              <div className="field"><label>{t('employee')}</label><select required value={advForm.employee_id} onChange={(e) => setAdvForm({ ...advForm, employee_id: e.target.value })}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
              <div className="row2">
                <div className="field"><label>{t('amount')} (৳)</label><input type="number" required value={advForm.amount} onChange={(e) => setAdvForm({ ...advForm, amount: e.target.value })} /></div>
                <div className="field"><label>{t('month')}</label><input type="month" value={advForm.month} onChange={(e) => setAdvForm({ ...advForm, month: e.target.value })} /></div>
              </div>
              <div className="field"><label>{t('reason')}</label><input value={advForm.reason} onChange={(e) => setAdvForm({ ...advForm, reason: e.target.value })} /></div>
              <button className="btn primary small">{t('save')}</button>
            </form>
          </div>
          <div className="card table-wrap">
            {advances.length === 0 ? <div className="empty">{t('noData')}</div> : (
              <table><thead><tr><th>{t('employee')}</th><th className="right">{t('amount')}</th><th>{t('month')}</th><th>{t('status')}</th></tr></thead>
                <tbody>{advances.map((a) => <tr key={a.id}><td>{a.employee_name}</td><td className="right mono">{fmtMoney(a.amount_minor)}</td><td>{a.month}</td><td><StatusBadge status={a.status} /></td></tr>)}</tbody></table>
            )}
          </div>
        </div>
      )}

      {section === 'loan' && (
        <div className="grid cols2e">
          <div className="card">
            <h3>{t('requestLoan')}</h3>
            <form onSubmit={createLoan}>
              <div className="field"><label>{t('employee')}</label><select required value={loanForm.employee_id} onChange={(e) => setLoanForm({ ...loanForm, employee_id: e.target.value })}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></div>
              <div className="row2">
                <div className="field"><label>{t('principal')} (৳)</label><input type="number" required value={loanForm.principal} onChange={(e) => setLoanForm({ ...loanForm, principal: e.target.value })} /></div>
                <div className="field"><label>{t('installment')} (৳)</label><input type="number" required value={loanForm.installment} onChange={(e) => setLoanForm({ ...loanForm, installment: e.target.value })} /></div>
              </div>
              <div className="field"><label>{t('reason')}</label><input value={loanForm.reason} onChange={(e) => setLoanForm({ ...loanForm, reason: e.target.value })} /></div>
              <button className="btn primary small">{t('save')}</button>
            </form>
          </div>
          <div className="card table-wrap">
            {loans.length === 0 ? <div className="empty">{t('noData')}</div> : (
              <table><thead><tr><th>{t('employee')}</th><th className="right">{t('principal')}</th><th className="right">{t('remaining')}</th><th>{t('status')}</th></tr></thead>
                <tbody>{loans.map((l) => <tr key={l.id}><td>{l.employee_name}</td><td className="right mono">{fmtMoney(l.principal_minor)}</td><td className="right mono">{fmtMoney(l.remaining_minor)}</td><td><StatusBadge status={l.status} /></td></tr>)}</tbody></table>
            )}
          </div>
        </div>
      )}

      {slip && <PayslipModal itemId={slip} onClose={() => setSlip(null)} />}
      {edit && (
        <Modal title={t('editItem')} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn primary" form="editItemForm">{t('save')}</button></>}>
          <form id="editItemForm" onSubmit={saveEdit}>
            <div className="field"><label>{t('employee')}</label><b>{edit.employee_name}</b></div>
            <div className="row3">
              <div className="field"><label>{t('overtime')} (৳)</label><input type="number" value={editForm.overtime} onChange={(e) => setEditForm({ ...editForm, overtime: e.target.value })} /></div>
              <div className="field"><label>{t('festivalBonus')} (৳)</label><input type="number" value={editForm.festival_bonus} onChange={(e) => setEditForm({ ...editForm, festival_bonus: e.target.value })} /></div>
              <div className="field"><label>{t('otherDeduction')} (৳)</label><input type="number" value={editForm.other_deduction} onChange={(e) => setEditForm({ ...editForm, other_deduction: e.target.value })} /></div>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function EmployeePayroll() {
  const { t, fmtMoney } = useT();
  const [items, setItems] = useState([]);
  const [slip, setSlip] = useState(null);
  const [advances, setAdvances] = useState([]);
  const [loans, setLoans] = useState([]);
  const [adv, setAdv] = useState({ amount: '', reason: '' });
  const [loan, setLoan] = useState({ principal: '', installment: '', reason: '' });
  const toast = useToast();

  async function load() {
    const [i, a, l] = await Promise.all([api('/payroll/mine'), api('/advances'), api('/loans')]);
    setItems(i); setAdvances(a); setLoans(l);
  }
  useEffect(() => { load(); }, []);
  async function reqAdv(e) { e.preventDefault(); try { await api('/advances', { method: 'POST', body: adv }); setAdv({ amount: '', reason: '' }); toast(t('saved')); load(); } catch (err) { toast(err.message, true); } }
  async function reqLoan(e) { e.preventDefault(); try { await api('/loans', { method: 'POST', body: loan }); setLoan({ principal: '', installment: '', reason: '' }); toast(t('saved')); load(); } catch (err) { toast(err.message, true); } }

  return (
    <>
      <PageHead title={t('myPayslips')} />
      <div className="card table-wrap" style={{ marginBottom: 14 }}>
        <table>
          <thead><tr><th>{t('month')}</th><th className="right">{t('gross')}</th><th className="right">{t('deductions')}</th><th className="right">{t('netPay')}</th><th>{t('status')}</th><th></th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="mono">{i.month}</td><td className="right mono">{fmtMoney(i.gross)}</td>
                <td className="right mono">{fmtMoney(i.gross - i.net)}</td><td className="right mono"><b>{fmtMoney(i.net)}</b></td>
                <td><StatusBadge status={i.run_status} /></td>
                <td><button className="btn small" onClick={() => setSlip(i.id)}>{t('payslip')}</button></td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={6} className="empty">{t('noData')}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="grid cols2e">
        <div className="card">
          <h3>{t('requestAdvance')}</h3>
          <form onSubmit={reqAdv}>
            <div className="field"><label>{t('amount')} (৳)</label><input type="number" required value={adv.amount} onChange={(e) => setAdv({ ...adv, amount: e.target.value })} /></div>
            <div className="field"><label>{t('reason')}</label><input value={adv.reason} onChange={(e) => setAdv({ ...adv, reason: e.target.value })} /></div>
            <button className="btn primary small">{t('save')}</button>
          </form>
          {advances.map((a) => <div key={a.id} className="tiny" style={{ marginTop: 6 }}>{a.month} · {fmtMoney(a.amount_minor)} · <StatusBadge status={a.status} /></div>)}
        </div>
        <div className="card">
          <h3>{t('requestLoan')}</h3>
          <form onSubmit={reqLoan}>
            <div className="row2">
              <div className="field"><label>{t('principal')} (৳)</label><input type="number" required value={loan.principal} onChange={(e) => setLoan({ ...loan, principal: e.target.value })} /></div>
              <div className="field"><label>{t('installment')} (৳)</label><input type="number" required value={loan.installment} onChange={(e) => setLoan({ ...loan, installment: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('reason')}</label><input value={loan.reason} onChange={(e) => setLoan({ ...loan, reason: e.target.value })} /></div>
            <button className="btn primary small">{t('save')}</button>
          </form>
          {loans.map((l) => <div key={l.id} className="tiny" style={{ marginTop: 6 }}>{fmtMoney(l.remaining_minor)} / {fmtMoney(l.principal_minor)} · <StatusBadge status={l.status} /></div>)}
        </div>
      </div>
      {slip && <PayslipModal itemId={slip} onClose={() => setSlip(null)} />}
    </>
  );
}

export default function PayrollPage() {
  const [user, setUser] = useState(null);
  useEffect(() => { setUser(getUser()); }, []);
  if (!user) return <div className="empty">...</div>;
  return user.role === 'employee' ? <EmployeePayroll /> : <AdminPayroll />;
}
