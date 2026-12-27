'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { PageHead, useToast } from '@/components/ui';

export default function OrgChartPage() {
  const { t, fmtNum } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);

  useEffect(() => {
    api('/org-chart').then(setData).catch((e) => toast(e.message, true));
  }, []);

  return (
    <>
      <PageHead title={t('orgChart')} subtitle={data ? `${fmtNum(data.total)} ${t('active')} ${t('employees')}` : ''} />
      {!data && <div className="card empty">...</div>}
      {data && (
        <div className="grid cols2">
          {data.departments.map((d) => (
            <div className="card" key={d.id ?? d.name}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>🏢 {d.name}</h3>
                <span className="badge b-blue">{d.total}</span>
              </div>
              {d.designations.map((g) => (
                <div key={g.id ?? g.name} style={{ marginBottom: 10 }}>
                  <div className="tiny muted" style={{ fontWeight: 700, marginBottom: 4 }}>{g.name}</div>
                  <div className="pill-row" style={{ flexWrap: 'wrap' }}>
                    {g.employees.map((e) => (
                      <span key={e.id} className="badge b-grey" title={e.code}>
                        {e.name}{e.branch_name ? ` · ${e.branch_name}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {d.designations.length === 0 && <div className="empty tiny">{t('noData')}</div>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
