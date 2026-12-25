'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead } from '@/components/ui';

export default function BirthdaysPage() {
  const { t } = useT();
  const [data, setData] = useState({ birthdays: [], anniversaries: [] });
  useEffect(() => { api('/celebrations').then(setData).catch(() => {}); }, []);
  return (
    <>
      <PageHead title={t('birthdays')} subtitle={data.month} />
      <div className="grid cols2e">
        <div className="card">
          <h3>🎂 {t('birthdaysTab')}</h3>
          {data.birthdays.length === 0 ? <div className="empty">{t('noData')}</div> : data.birthdays.map((b) => (
            <div key={b.employee_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <span><b>{b.name}</b> <span className="tiny muted">{b.code}</span></span>
              <span className="badge b-violet">{b.date.slice(5)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h3>🏆 {t('anniversaries')}</h3>
          {data.anniversaries.length === 0 ? <div className="empty">{t('noData')}</div> : data.anniversaries.map((a) => (
            <div key={a.employee_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <span><b>{a.name}</b> <span className="tiny muted">{a.code}</span></span>
              <span className="badge b-green">{a.years} {t('years')}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
