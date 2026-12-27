'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { api } from '@/lib/api';

function useOutside(ref, onClose) {
  useEffect(() => {
    function h(e) { if (ref.current && !ref.current.contains(e.target)) onClose(); }
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ref, onClose]);
}

// ---------- Global search ----------
export function SearchBox({ t }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  useOutside(boxRef, () => setOpen(false));

  useEffect(() => {
    const text = q.trim();
    if (!text) { setRes(null); return; }
    const timer = setTimeout(() => {
      api('/search?q=' + encodeURIComponent(text)).then((r) => { setRes(r); setOpen(true); }).catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  function go(link) { setOpen(false); setQ(''); setRes(null); router.push(link); }

  const groups = res ? [
    { label: t('employees'), items: (res.employees || []).map((e) => ({ key: 'e' + e.id, title: e.name, sub: [e.code, e.designation_name].filter(Boolean).join(' · '), link: '/app/employees' })) },
    { label: t('notices'), items: (res.notices || []).map((n) => ({ key: 'n' + n.id, title: n.title, sub: '', link: '/app/notices' })) },
    { label: t('helpdesk'), items: (res.tickets || []).map((x) => ({ key: 't' + x.id, title: x.subject, sub: x.status, link: '/app/helpdesk' })) },
    { label: t('recruitment'), items: (res.jobs || []).map((j) => ({ key: 'j' + j.id, title: j.title, sub: j.department || '', link: '/app/recruitment' })) },
  ].filter((g) => g.items.length) : [];

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => res && setOpen(true)}
        placeholder={'🔍 ' + t('search')}
        aria-label={t('search')}
        style={{ width: 190, border: '1px solid var(--line)', borderRadius: 9, padding: '7px 10px', background: 'var(--card)', fontSize: 13 }}
      />
      {open && res && (
        <div style={{ position: 'absolute', top: '115%', left: 0, width: 330, maxHeight: 400, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, boxShadow: '0 12px 30px rgba(0,0,0,.15)', zIndex: 70, padding: 8 }}>
          {groups.length === 0 && <div className="empty tiny">{t('noData')}</div>}
          {groups.map((g) => (
            <div key={g.label} style={{ marginBottom: 6 }}>
              <div className="tiny muted" style={{ padding: '4px 6px', fontWeight: 700 }}>{g.label}</div>
              {g.items.map((it) => (
                <button key={it.key} type="button" onClick={() => go(it.link)}
                  style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'transparent', padding: '6px 8px', borderRadius: 8, cursor: 'pointer', color: 'inherit' }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{it.title}</div>
                  {it.sub && <div className="tiny muted">{it.sub}</div>}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Notification bell ----------
export function Bell({ t, pathname }) {
  const router = useRouter();
  const [data, setData] = useState({ unread: 0, rows: [] });
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useOutside(ref, () => setOpen(false));

  async function load() {
    try { setData(await api('/notifications')); } catch {}
  }
  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [pathname]);

  async function openRow(r) {
    try { if (!r.read_at) await api('/notifications/' + r.id + '/read', { method: 'POST' }); } catch {}
    setOpen(false);
    load();
    if (r.link) router.push(r.link);
  }
  async function readAll() {
    try { await api('/notifications/read-all', { method: 'POST' }); } catch {}
    load();
  }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="icon-btn" onClick={() => { setOpen(!open); if (!open) load(); }} title={t('notifications')} aria-label={t('notifications')} style={{ position: 'relative' }}>
        🔔
        {data.unread > 0 && (
          <span style={{ position: 'absolute', top: -3, right: -3, background: '#dc2626', color: '#fff', borderRadius: 999, fontSize: 10, fontWeight: 700, padding: '1px 5px', lineHeight: '14px' }}>{data.unread > 99 ? '99+' : data.unread}</span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '120%', right: 0, width: 330, maxHeight: 420, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, boxShadow: '0 12px 30px rgba(0,0,0,.15)', zIndex: 70, padding: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 6px 8px' }}>
            <b>{t('notifications')}</b>
            {data.unread > 0 && <button className="btn small" onClick={readAll}>{t('markAllRead')}</button>}
          </div>
          {data.rows.length === 0 && <div className="empty tiny">{t('noNotifications')}</div>}
          {data.rows.map((r) => (
            <button key={r.id} type="button" onClick={() => openRow(r)}
              style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, borderRadius: 8, padding: '8px 8px', cursor: 'pointer', color: 'inherit', background: r.read_at ? 'transparent' : 'var(--bg-2, rgba(13,148,136,.08))' }}>
              <div style={{ fontWeight: r.read_at ? 500 : 700, fontSize: 13 }}>{r.title}</div>
              {r.body && <div className="tiny muted">{r.body}</div>}
              <div className="tiny muted">{r.created_at ? new Date(r.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) : ''}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Built-in assistant (rule based, read only) ----------
export function Assistant({ t }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open]);

  async function send(msg) {
    const content = (msg ?? text).trim();
    if (!content || busy) return;
    setText('');
    setMessages((m) => [...m, { role: 'user', text: content }]);
    setBusy(true);
    try {
      const res = await api('/assistant/chat', { method: 'POST', body: { message: content } });
      setMessages((m) => [...m, { role: 'bot', text: res.reply }]);
      setSuggestions(res.suggestions || []);
    } catch (e) {
      setMessages((m) => [...m, { role: 'bot', text: e.message }]);
    } finally { setBusy(false); }
  }

  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} title={t('assistant')} aria-label={t('assistant')}>🤖</button>
      {open && (
        <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="modal" style={{ maxWidth: 470 }}>
            <div className="modal-head">
              <h2>🤖 {t('assistant')}</h2>
              <button className="close-x" onClick={() => setOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="tiny muted" style={{ marginBottom: 8 }}>{t('assistantNote')}</div>
              <div ref={listRef} style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 10, padding: 10, marginBottom: 10 }}>
                {messages.length === 0 && <div className="tiny muted">{t('assistantHello')}</div>}
                {messages.map((m, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', margin: '6px 0' }}>
                    <div style={{ maxWidth: '85%', padding: '8px 11px', borderRadius: 12, fontSize: 13, whiteSpace: 'pre-wrap', lineHeight: 1.5, background: m.role === 'user' ? 'var(--teal, #0d9488)' : 'var(--bg-2, #f1f5f9)', color: m.role === 'user' ? '#fff' : 'inherit' }}>{m.text}</div>
                  </div>
                ))}
                {busy && <div className="tiny muted">…</div>}
              </div>
              {(messages.length === 0 || suggestions.length > 0) && (
                <div className="pill-row" style={{ marginBottom: 8, flexWrap: 'wrap' }}>
                  {(messages.length === 0 ? [t('suggestLeave'), t('suggestPayslip'), t('suggestAttendance'), t('suggestPending')] : suggestions).map((s) => (
                    <button key={s} type="button" className="btn small" onClick={() => send(s)}>{s}</button>
                  ))}
                </div>
              )}
              <form onSubmit={(e) => { e.preventDefault(); send(); }} style={{ display: 'flex', gap: 8 }}>
                <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('assistantAsk')} style={{ flex: 1, border: '1px solid var(--line)', borderRadius: 9, padding: '8px 10px' }} />
                <button className="btn primary" disabled={busy}>{t('send')}</button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
