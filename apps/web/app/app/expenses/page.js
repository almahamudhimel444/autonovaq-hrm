'use client';

import { useEffect, useState } from 'react';
import { api, getUser } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge, useToast } from '@/components/ui';

export default function ExpensesPage() {
  const { t, fmtMoney } = useT();
  const toast = useToast();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
  const [user, setUser] = useState(null);
  const [rows, setRows] = useState([]);
  const [emps, setEmps] = useState([]);
  const [form, setForm] = useState({ employee_id: '', category: 'Travel', amount: '', expense_date: today, description: '' });
  const isAdmin = user && ['company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(user.role);

  async function load() {
    try { setRows(await api('/expenses')); } catch (e) { toast(e.message, true); }
  }
  useEffect(() => { setUser(getUser()); }, []);
  useEffect(() => { if (user) { load(); if (isAdmin) api('/employees').then(setEmps); } }, [user]);

  async function create(e) {
    e.preventDefault();
    try { await api('/expenses', { method: 'POST', body: { ...form, employee_id: form.employee_id || undefined } }); setForm({ ...form, amount: '', description: '' }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }
  async function decide(r, decision) {
    try { await api('/approvals/decide', { method: 'POST', body: { type: 'expense', id: r.id, decision } }); toast(t('saved')); load(); }
    catch (e) { toast(e.message, true); }
  }

  return (
    <>
      <PageHead title={isAdmin ? t('expenses') : t('myExpenses')} />
      <div className="grid cols2e" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('newExpense')}</h3>
          <p className="sub">{t('autoApproveNote')}</p>
          <form onSubmit={create} style={{ marginTop: 10 }}>
            {isAdmin && (
              <div className="field"><label>{t('employee')}</label>
                <select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })}><option value="">-</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
              </div>
            )}
            <div className="row2">
              <div className="field"><label>{t('categoryExp')}</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['Travel', 'Office', 'General', 'Other'].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div className="field"><label>{t('amount')} (৳)</label><input type="number" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            </div>
            <div className="field"><label>{t('expenseDate')}</label><input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></div>
            <div className="field"><label>{t('description')}</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <button className="btn primary small">{t('save')}</button>
          </form>
        </div>
        <div className="card table-wrap">
          {rows.length === 0 ? <div className="empty">{t('noData')}</div> : (
            <table>
              <thead><tr><th>{t('date')}</th>{isAdmin && <th>{t('employee')}</th>}<th>{t('category')}</th><th className="right">{t('amount')}</th><th>{t('status')}</th>{isAdmin && <th></th>}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.expense_date}</td>{isAdmin && <td>{r.employee_name}</td>}<td>{r.category}</td>
                    <td className="right mono">{fmtMoney(r.amount_minor)}</td><td><StatusBadge status={r.status} /></td>
                    {isAdmin && <td>{r.status === 'Pending' && <div className="pill-row"><button className="btn small approve" onClick={() => decide(r, 'Approved')}>{t('approve')}</button><button className="btn small reject" onClick={() => decide(r, 'Rejected')}>{t('reject')}</button></div>}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
