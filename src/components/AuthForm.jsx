'use client';
import { useState, useSyncExternalStore } from 'react';

const PAGES = ['/pos', '/purchase-orders', '/petty-cash', '/menu', '/report'];
const noop = () => () => {};

export default function AuthForm({ action, title, button, fields, extra, styles: s, children }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // False until the page is interactive, so the form cannot submit natively.
  const ready = useSyncExternalStore(noop, () => true, () => false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(event.currentTarget)), ...extra }),
      });
      if (res.ok) {
        const next = new URLSearchParams(window.location.search).get('next');
        window.location.assign(PAGES.includes(next) ? next : '/'); // only our own pages
        return;
      }
      setError((await res.json()).error);
    } catch {
      setError('Could not reach the server. Check your connection.');
    }
    setBusy(false);
  }

  return (
    <main className={s.page}>
      <h1>{title}</h1>
      <form className={s.form} method="post" onSubmit={submit}>
        {fields.map(([label, name, type, autoComplete]) => (
          <label key={name}>{label}
            <input name={name} type={type} autoComplete={autoComplete} required minLength={autoComplete === 'new-password' ? 10 : undefined} />
          </label>
        ))}
        <button disabled={!ready || busy}>{button}</button>
      </form>
      <p role="alert" className={s.error}>{error}</p>
      {children}
    </main>
  );
}
