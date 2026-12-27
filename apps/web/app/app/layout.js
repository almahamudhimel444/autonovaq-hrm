'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, getUser, clearSession, getToken } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { SearchBox, Bell, Assistant } from '@/components/topbar-tools';

const ADMIN_NAV = [
  { group: 'navMain', items: [['dashboard', '/app', '🏠']] },
  { group: 'navManage', items: [
    ['employees', '/app/employees', '👥'],
    ['orgChart', '/app/org-chart', '🏢'],
    ['attendance', '/app/attendance', '📍'],
    ['leave', '/app/leave', '🌴'],
    ['payroll', '/app/payroll', '💰'],
    ['approvals', '/app/approvals', '✅'],
    ['dailyReports', '/app/daily-reports', '📝'],
    ['bonuses', '/app/bonuses', '🎁'],
    ['notices', '/app/notices', '📢'],
    ['birthdays', '/app/birthdays', '🎂'],
    ['onboarding', '/app/onboarding', '🧩'],
    ['recruitment', '/app/recruitment', '🧑‍💼'],
    ['performance', '/app/performance', '📈'],
    ['trainings', '/app/trainings', '🎓'],
    ['assets', '/app/assets', '💻'],
    ['recognition', '/app/recognition', '🏅'],
    ['enps', '/app/enps', '🗳️'],
    ['helpdesk', '/app/helpdesk', '🎧'],
    ['expenses', '/app/expenses', '🧾'],
    ['reports', '/app/reports', '📊'],
  ] },
  { group: 'navSystem', items: [['trashBin', '/app/trash', '🗑️'], ['settings', '/app/settings', '⚙️']] },
];

const EMPLOYEE_NAV = [
  { group: 'navMain', items: [['dashboard', '/app', '🏠']] },
  { group: 'navSelf', items: [
    ['myAttendance', '/app/attendance', '📍'],
    ['myLeave', '/app/leave', '🌴'],
    ['myDailyReports', '/app/daily-reports', '📝'],
    ['myPayslips', '/app/payroll', '💰'],
    ['myExpenses', '/app/expenses', '🧾'],
    ['myTickets', '/app/helpdesk', '🎧'],
    ['notices', '/app/notices', '📢'],
    ['recognition', '/app/recognition', '🏅'],
    ['enps', '/app/enps', '🗳️'],
    ['trainings', '/app/trainings', '🎓'],
  ] },
];

export default function AppLayout({ children }) {
  const { t, lang, setLang } = useT();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    setUser(getUser());
    api('/auth/me').then((res) => {
      setUser(res.user);
      setCompany(res.company);
      setReady(true);
    }).catch(() => { clearSession(); router.replace('/login'); });
  }, [router]);

  useEffect(() => { setMenuOpen(false); }, [pathname]);

  const isAdmin = user && ['ceo', 'company_admin', 'hr_manager', 'branch_manager', 'accountant'].includes(user.role);
  useEffect(() => {
    if (!isAdmin) return;
    api('/approvals').then((rows) => {
      setPendingCount(rows.filter((r) => r.status === 'Pending').length);
    }).catch(() => {});
  }, [isAdmin, pathname]);

  function logout() {
    clearSession();
    router.replace('/login');
  }

  const showCeoPanel = user && ['ceo', 'company_admin'].includes(user.role);
  const nav = isAdmin
    ? [
        ADMIN_NAV[0],
        ...(showCeoPanel ? [{ group: 'navExec', items: [['ceoPanel', '/app/ceo', '👔']] }] : []),
        ...ADMIN_NAV.slice(1),
      ]
    : EMPLOYEE_NAV;
  const initials = (user?.name || 'U').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="shell">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <Link href="/app" className="brand" title={t('dashboard')}>
          <span className="brand-mark">S</span>
          <div>
            <b>{t('appName')}</b>
            <span>{t('brandSub')}</span>
          </div>
        </Link>
        <nav className="nav">
          {nav.map((grp) => (
            <div key={grp.group}>
              <div className="nav-label">{t(grp.group)}</div>
              {grp.items.map(([key, href, ic]) => {
                const active = href === '/app' ? pathname === '/app' : pathname.startsWith(href);
                return (
                  <Link key={href} href={href} className={active ? 'active' : ''}>
                    <span className="ico">{ic}</span>
                    <span>{t(key)}</span>
                    {href === '/app/approvals' && pendingCount > 0 && <span className="count">{pendingCount}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          <div>{company?.name || ''}</div>
          <button onClick={logout}>{t('logout')}</button>
        </div>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="btn small menu-btn" onClick={() => setMenuOpen(true)}>☰</button>
          <SearchBox t={t} />
          <div className="spacer" />
          <Assistant t={t} />
          <Bell t={t} pathname={pathname} />
          <button className="icon-btn" onClick={toggleTheme} title={theme === 'dark' ? t('lightMode') : t('darkMode')} aria-label={t('theme')}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <div className="lang-switch">
            <button className={lang === 'bn' ? 'on' : ''} onClick={() => setLang('bn')}>বাংলা</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
          <div className="who">
            <b>{user?.name || ''}</b>
            <span>{user?.role?.replace('_', ' ') || ''}</span>
          </div>
          <div className="avatar">{initials}</div>
        </header>
        <div className="content">{ready ? children : <div className="empty">...</div>}</div>
      </div>
    </div>
  );
}
