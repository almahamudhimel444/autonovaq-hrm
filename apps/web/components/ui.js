'use client';

import { createContext, useContext, useState, useCallback } from 'react';

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, isErr = false) => {
    setToast({ msg, isErr });
    setTimeout(() => setToast(null), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && <div className={`toast ${toast.isErr ? 'err' : ''}`}>{toast.msg}</div>}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function Modal({ title, onClose, children, footer, wide }) {
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="close-x" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function PageHead({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="spacer">{actions}</div>}
    </div>
  );
}

const BADGE_COLORS = {
  Active: 'b-green', Approved: 'b-green', Present: 'b-green', Paid: 'b-green', Resolved: 'b-green', Available: 'b-green',
  Hired: 'b-green', Open: 'b-blue', In: 'b-blue', Interview: 'b-blue', Processed: 'b-blue', 'In Progress': 'b-blue',
  Assigned: 'b-blue', Pending: 'b-amber', Draft: 'b-amber', Late: 'b-amber', WFH: 'b-violet', Applied: 'b-violet',
  Resigned: 'b-red', Rejected: 'b-red', Absent: 'b-red', Closed: 'b-grey', Inactive: 'b-grey', Offered: 'b-amber',
};

export function StatusBadge({ status }) {
  if (!status) return null;
  const cls = BADGE_COLORS[status] || 'b-grey';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function Loading({ t }) {
  return <div className="empty">{t ? t('noData') : 'Loading...'}</div>;
}

export function Empty({ text }) {
  return <div className="empty">{text}</div>;
}
