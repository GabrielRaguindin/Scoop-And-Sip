'use client';
import { useEffect, useState } from 'react';
import { loadDay, importJSON, importCSV, resetDay } from '@/lib/storage';
import { useCan } from '@/lib/useCan';
import s from './StorageGuard.module.css';

// Replaces the page with a warning while the stored day cannot be read.
export default function StorageGuard({ children }) {
  const [damage, setDamage] = useState(null);
  const [message, setMessage] = useState('');
  const allowed = useCan();

  useEffect(() => {
    const check = () => { try { loadDay(); setDamage(null); } catch (e) { setDamage(e); } };
    check();
    const events = ['storage', 'sns-corrupt'];
    events.forEach((n) => window.addEventListener(n, check));
    return () => events.forEach((n) => window.removeEventListener(n, check));
  }, []);

  if (!damage) return children;

  function download() {
    const url = URL.createObjectURL(new Blob([damage.raw ?? ''], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: 'scoop-and-sip-raw-backup.txt' }).click();
    URL.revokeObjectURL(url);
  }

  async function restore(event) {
    const input = event.target;
    const file = input.files[0];
    if (file && window.confirm('Replace the damaged data with this backup?')) {
      try {
        (file.name.toLowerCase().endsWith('.csv') ? importCSV : importJSON)(await file.text());
        setDamage(null);
      } catch (e) { setMessage(e.message); }
    }
    input.value = '';
  }

  function reset() {
    if (window.confirm('Clear the damaged day? Export the raw backup first.') && resetDay({ confirm: true })) setDamage(null);
  }

  return (
    <main className={s.banner}>
      <div role="alert">
        <h1>Today’s data is damaged or unreadable</h1>
        <p>Nothing has been cleared. Stop recording, export the raw backup and tell your manager.</p>
      </div>
      <button disabled={damage.raw === null || !allowed('exportData')} onClick={download}>Export raw backup</button>
      <label>Restore from backup file<input disabled={!allowed('restoreData')} type="file" accept=".json,.csv" onChange={restore} /></label>
      <button disabled={!allowed('closeDay')} onClick={reset}>Reset day</button>
      <p role="status">{message}</p>
    </main>
  );
}
