'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, StatusBadge } from '@/components/ui';

function shortMoney(minor) {
  const taka = Number(minor || 0) / 100;
  if (!taka) return '0';
  if (taka >= 100000) return `${(taka / 100000).toFixed(2)}L`;
  if (taka >= 1000) return `${Math.round(taka / 1000)}k`;
  return `${Math.round(taka)}`;
}

export default function CeoPanel() {
  const { t, fmtNum, fmtMoney } = useT();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api('/ceo/overview')
      .then((res) => { if (alive) { setD(res); setErr(''); } })
      .catch((e) => { if (alive) setErr(e.message); });
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener('focus', load);
    return () => { alive = false; clearInterval(timer); window.removeEventListener('focus', load); };
  }, []);

  if (err) return <div className="empty">{err}</div>;
  if (!d) return <div className="empty">...</div>;

  const hc = d.headcount || {};
  const att = d.attendance || {};
  const fin = d.finance || {};
  const pay = d.payroll || {};
  const pending = d.pending || {};
  const depts = hc.byDepartment || [];
  const maxDept = Math.max(1, ...depts.map((x) => Number(x.count || 0)));
  const pendingRows = [
    ['leave', t('leave'), pending.leave],
    ['expense', t('expenses'), pending.expense],
    ['bonus', t('bonuses'), pending.bonus],
    ['advance', t('ceoAdvanceApproved'), pending.advance],
    ['loan', t('ceoLoanOutstanding'), pending.loan],
    ['attendance_correction', t('attendance'), pending.attendance_correction],
  ];

  return (
    <>
      <PageHead title={t('ceoTitle')} subtitle={`${d.company?.name || ''} · ${d.today} · ${t('month')} ${d.month}`} />
      <p className="sub" style={{ marginTop: -6, marginBottom: 14 }}>{t('ceoSubtitle')}</p>

      <div className="grid kpis" style={{ marginBottom: 14 }}>
        <Link href="/app/employees" className="card kpi kpi-link">
          <div className="ic ic-green">👥</div>
          <div>
            <div className="num">{fmtNum(hc.total)}</div>
            <div className="lbl">{t('kpiEmployees')}</div>
            <div className="tiny muted">{t('active')}: {fmtNum(hc.active)} · {t('ceoOnProbation')}: {fmtNum(hc.probation)}</div>
          </div>
        </Link>
        <Link href="/app/attendance" className="card kpi kpi-link">
          <div className="ic ic-blue">📍</div>
          <div>
            <div className="num">{fmtNum(att.present)}</div>
            <div className="lbl">{t('kpiPresentToday')}</div>
            <div className="tiny muted">{t('leave')}: {fmtNum(att.onLeave)} · {t('late')}: {fmtNum(att.late)} · {t('ceoUnmarked')}: {fmtNum(att.unmarked)}</div>
          </div>
        </Link>
        <Link href="/app/approvals" className="card kpi kpi-link">
          <div className="ic ic-amber">✅</div>
          <div>
            <div className="num">{fmtNum(pending.total)}</div>
            <div className="lbl">{t('kpiPending')}</div>
            <div className="tiny muted">{t('ceoApprovals')}</div>
          </div>
        </Link>
        <Link href="/app/payroll" className="card kpi kpi-link">
          <div className="ic ic-violet">💰</div>
          <div>
            <div className="num">{pay.last ? fmtMoney(pay.last.totalNet) : '—'}</div>
            <div className="lbl">{t('kpiPayroll')} {pay.last ? `· ${pay.last.month}` : ''}</div>
            {pay.last && <div className="tiny"><StatusBadge status={pay.last.status} /></div>}
          </div>
        </Link>
      </div>

      <div className="fin-grid">
        <Link href="/app/payroll" className="fin-card">
          <div className="ic ic-green">💰</div>
          <div>
            <div className="lbl">{t('ceoPayrollThisMonth')}</div>
            <div className="num">{fmtMoney(pay.current?.net || 0)}</div>
            <div className="sub">{t('ceoGross')}: {fmtMoney(pay.current?.gross || 0)} · {fmtNum(pay.current?.employees || 0)} {t('employees')}</div>
          </div>
          <span className="arrow">→</span>
        </Link>
        <Link href="/app/bonuses" className="fin-card">
          <div className="ic ic-violet">🎁</div>
          <div>
            <div className="lbl">{t('ceoBonusApproved')}</div>
            <div className="num">{fmtMoney(fin.bonusApprovedMinor)}</div>
            <div className="sub">{t('ceoBudget')}: {fmtMoney(fin.bonusBudgetMinor)} · {t('pending')}: {fmtMoney(fin.bonusPendingMinor)}</div>
          </div>
          <span className="arrow">→</span>
        </Link>
        <Link href="/app/expenses" className="fin-card">
          <div className="ic ic-amber">🧾</div>
          <div>
            <div className="lbl">{t('ceoExpenseThisMonth')}</div>
            <div className="num">{fmtMoney(fin.expenseApprovedMinor)}</div>
            <div className="sub">{t('today')}: {fmtMoney(fin.dailyExpenseMinor)}</div>
          </div>
          <span className="arrow">→</span>
        </Link>
        <div className="fin-card" style={{ cursor: 'default' }}>
          <div className="ic ic-blue">🏦</div>
          <div>
            <div className="lbl">{t('ceoLoanOutstanding')}</div>
            <div className="num">{fmtMoney(fin.loanOutstandingMinor)}</div>
            <div className="sub">{t('ceoAdvanceApproved')}: {fmtMoney(fin.advanceApprovedMinor)}</div>
          </div>
        </div>
      </div>

      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('headcount')}</h3>
          <p className="sub">{fmtNum(hc.active)} {t('active')} · {fmtNum(hc.total)} {t('total')}</p>
          {depts.length === 0 ? <div className="empty">{t('noData')}</div> : depts.map((dp) => (
            <div className="dept-row" key={dp.name}>
              <span className="dname">{dp.name}</span>
              <div className="dbar"><i style={{ width: `${Math.max(6, (Number(dp.count || 0) / maxDept) * 100)}%` }} /></div>
              <span className="dnum">{fmtNum(dp.count)}</span>
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            <Link href="/app/employees" className="btn small">{t('employees')} →</Link>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card">
            <h3>{t('ceoAttendanceToday')}</h3>
            <p className="sub">{d.today}</p>
            <div className="grid kpis" style={{ gap: 10 }}>
              <div><div className="num" style={{ fontSize: 22, fontWeight: 700 }}>{fmtNum(att.present)}</div><div className="tiny muted">{t('present')}</div></div>
              <div><div className="num" style={{ fontSize: 22, fontWeight: 700 }}>{fmtNum(att.wfh)}</div><div className="tiny muted">{t('workFromHome')}</div></div>
              <div><div className="num" style={{ fontSize: 22, fontWeight: 700 }}>{fmtNum(att.onLeave)}</div><div className="tiny muted">{t('leave')}</div></div>
              <div><div className="num" style={{ fontSize: 22, fontWeight: 700 }}>{fmtNum(att.unmarked)}</div><div className="tiny muted">{t('ceoUnmarked')}</div></div>
            </div>
          </div>
          <div className="card">
            <h3>{t('ceoPendingByType')}</h3>
            <p className="sub">{t('pending')}: <b>{fmtNum(pending.total)}</b></p>
            {pendingRows.map(([key, label, n]) => (
              <div key={key} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
                <span>{label}</span>
                <b>{fmtNum(n || 0)}</b>
              </div>
            ))}
            <div style={{ marginTop: 12 }}>
              <Link href="/app/approvals" className="btn small">{t('approvalsInbox')} →</Link>
            </div>
          </div>
        </div>
      </div>

      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('ceoTopPerformers')}</h3>
          <p className="sub">{t('recognition')}</p>
          {(d.topPerformers || []).length === 0 ? <div className="empty">{t('noData')}</div> : d.topPerformers.map((p, i) => (
            <div key={p.employee_id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <b style={{ width: 22 }}>{i + 1}.</b>
              <div style={{ flex: 1 }}>
                <b style={{ fontSize: 14 }}>{p.employee_name}</b>
                <div className="tiny muted">{p.designation_name}</div>
              </div>
              <span className="badge b-green">{fmtNum(p.points)} {t('ceoPoints')}</span>
              <span className="tiny muted">{fmtNum(p.awards)} {t('ceoAwards')}</span>
            </div>
          ))}
          <div style={{ marginTop: 12 }}><Link href="/app/recognition" className="btn small">{t('recognition')} →</Link></div>
        </div>

        <div className="card">
          <h3>{t('ceoRecentJoiners')}</h3>
          <p className="sub">{t('employees')}</p>
          {(d.recentJoiners || []).length === 0 ? <div className="empty">{t('noData')}</div> : d.recentJoiners.map((e) => (
            <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <div>
                <b style={{ fontSize: 14 }}>{e.name}</b>
                <div className="tiny muted">{e.designation_name} · {e.department_name}</div>
              </div>
              <span className="tiny muted">{e.joining_date}</span>
            </div>
          ))}
          <div style={{ marginTop: 12 }}><Link href="/app/employees" className="btn small">{t('employees')} →</Link></div>
        </div>
      </div>

      <div className="grid cols2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>{t('ceoEngagement')}</h3>
          <p className="sub">{d.month}</p>
          <div className="pill-row" style={{ alignItems: 'center' }}>
            <span className="badge b-blue">{t('ceoEnpsScore')}: {d.enps?.score != null ? d.enps.score : '—'}</span>
            <span className="tiny muted">{d.enps?.response_count || 0} {t('responses')}</span>
          </div>
          <div style={{ marginTop: 10, fontSize: 13.5 }}>
            {t('ceoLeaveThisMonth')}: <b>{fmtNum(d.leaves?.approved || 0)}</b> ({fmtNum(d.leaves?.days || 0)} {t('days')}, {fmtNum(d.leaves?.unpaidApproved || 0)} {t('ceoUnpaidLeaves')})
          </div>
          <div style={{ marginTop: 6, fontSize: 13.5 }}>
            {t('kpiOpenTickets')}: <b>{fmtNum(d.openTickets || 0)}</b>
          </div>
          <div style={{ marginTop: 12 }}>
            <Link href="/app/enps" className="btn small">{t('enps')} →</Link>
            <Link href="/app/helpdesk" className="btn small" style={{ marginLeft: 8 }}>{t('helpdesk')} →</Link>
          </div>
        </div>

        <div className="card">
          <h3>{t('ceoByDesignation')} · {t('ceoByBranch')}</h3>
          <p className="sub">{t('employees')}</p>
          {(hc.byDesignation || []).map((g) => (
            <div key={g.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
              <span>{g.name}</span>
              <b>{fmtNum(g.count)}</b>
            </div>
          ))}
          <div className="pill-row" style={{ marginTop: 10 }}>
            {(hc.byBranch || []).map((b) => (
              <span key={b.name} className="badge b-blue">🏢 {b.name}: {fmtNum(b.count)}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <h3>{t('ceoCelebrations')}</h3>
        <p className="sub">{t('celebrationsThisMonth')}</p>
        {(d.celebrations || []).length === 0 ? <div className="empty">{t('noData')}</div> : (
          <div className="pill-row">
            {d.celebrations.map((c) => {
              const bday = c.date_of_birth && c.date_of_birth.slice(5, 7) === d.month.slice(5, 7);
              return (
                <span key={c.id} className="badge b-amber">
                  {bday ? '🎂' : '🎉'} {c.name} · {bday ? c.date_of_birth.slice(5) : c.joining_date.slice(5)}
                </span>
              );
            })}
          </div>
        )}
        <div style={{ marginTop: 12 }}><Link href="/app/birthdays" className="btn small">{t('birthdays')} →</Link></div>
      </div>
    </>
  );
}
