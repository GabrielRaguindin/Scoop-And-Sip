'use client';
import { useCallback, useEffect, useState } from 'react';
import s from './staff.module.css';

const ROLES = [['cashier', 'Cashier'], ['shift_lead', 'Shift lead'], ['owner', 'Owner']];

async function call(url, method, body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

export default function StaffPage() {
  const [data, setData] = useState({ staff: [] });
  const [link, setLink] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => call('/api/staff', 'GET').then(setData).catch((e) => setMessage(e.message)), []);
  useEffect(() => { load(); }, [load]);

  async function change(userId, changes) {
    setMessage('');
    try { await call('/api/staff', 'PATCH', { userId, ...changes }); } catch (e) { setMessage(e.message); }
    load();
  }

  async function invite(event) {
    event.preventDefault();
    const role = new FormData(event.currentTarget).get('role');
    setMessage('');
    setLink('');
    try {
      const { path, hours } = await call('/api/invites', 'POST', { role });
      setLink(window.location.origin + path);
      setMessage(`Link works once and expires in ${hours} hours`);
    } catch (e) { setMessage(e.message); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setMessage('Link copied'); }
    catch { setMessage('Copy is blocked. Select the link and copy it.'); }
  }

  return (
    <main className={s.page}>
      <h1>Staff</h1>
      <form className={s.row} onSubmit={invite}>
        <label>Invite as <select name="role">{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <button>Create invite link</button>
      </form>
      {link && <div className={s.row}><input className={s.link} readOnly aria-label="Invite link" value={link} /><button onClick={copy}>Copy link</button></div>}
      <p role="status">{message}</p>
      <ul className={s.list}>
        {data.staff.map((m) => (
          <li key={m.userId} className={s.row}>
            <span className={s.name}>{m.name}<small>{m.email}{!m.active && ' · deactivated'}</small></span>
            <select aria-label={`Role: ${m.email}`} value={m.role} onChange={(e) => change(m.userId, { role: e.target.value })}>
              {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button disabled={m.userId === data.you} onClick={() => change(m.userId, { active: !m.active })}>{m.active ? 'Deactivate' : 'Reactivate'}</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
