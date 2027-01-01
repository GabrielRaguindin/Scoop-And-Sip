'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useCan } from '@/lib/useCan';
import { money } from '@/lib/useDay';
import s from './import.module.css';

const LABELS = { businessDate: 'business date', shift: 'shift', preparedBy: 'prepared by', openingFund: 'opening fund', actualCash: 'counted cash' };
const STATES = { new: 'New day', update: 'Adds to a saved day', imported: 'Already imported' };

async function send(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'The server refused the upload. Try fewer files.' }));
  if (!res.ok) throw new Error(data.error);
  return data;
}

export default function ImportPage() {
  const allowed = useCan();
  const [files, setFiles] = useState([]);
  const [preview, setPreview] = useState(null);
  const [questions, setQuestions] = useState([]); // conflicts as first reported, so a choice can be changed
  const [resolutions, setResolutions] = useState({});
  const [applyMenu, setApplyMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function run(action) {
    setBusy(true);
    setMessage('');
    try { await action(); } catch (e) { setMessage(e.message); }
    setBusy(false);
  }

  function choose(event) {
    const chosen = [...event.target.files];
    event.target.value = '';
    if (!chosen.length) return;
    run(async () => {
      setPreview(null);
      const next = await Promise.all(chosen.map(async (f) => ({ name: f.name, text: await f.text() })));
      const result = await send('/api/import/preview', { files: next });
      setFiles(next);
      setResolutions({});
      setApplyMenu(false);
      setQuestions(result.days.flatMap((d) => d.conflicts.map((c) => ({ ...c, key: d.key, date: d.header.businessDate }))));
      setPreview(result);
    });
  }

  function answer(q, index) {
    const next = { ...resolutions, [q.key]: { ...resolutions[q.key], [q.field]: q.values[index] } };
    setResolutions(next);
    run(async () => setPreview(await send('/api/import/preview', { files, resolutions: next })));
  }

  const commit = () => run(async () => {
    await send('/api/import/commit', { files, resolutions, applyMenu });
    setPreview(null);
    setMessage('Import saved');
  });

  if (!allowed('restoreData')) return <main className={s.page}><h1>Import backups</h1><p>Only the owner can import backups.</p></main>;
  const open = preview?.days.some((d) => d.conflicts.length);

  return (
    <main className={s.page}>
      <h1>Import backups</h1>
      <p>Choose your V1 JSON backups. Nothing is saved until you press Import.</p>
      <label>Backup files<input type="file" accept=".json,.csv" multiple disabled={busy} onChange={choose} /></label>
      <p role="status">{busy ? 'Working…' : message}</p>
      {preview?.rejected.map((r) => <p key={r.name} className={s.bad}>{r.name}: {r.error}</p>)}
      {preview?.days.map((d) => (
        <section key={d.key} className={s.day}>
          <h2>{d.header.businessDate} {d.header.shift}</h2>
          <p><strong>{STATES[d.state]}</strong> · {d.files.join(', ')}</p>
          <p>{d.counts.sales} sales, {d.counts.purchaseOrders} purchase orders, {d.counts.pettyCash} petty cash, {d.counts.voided} voided</p>
          <p>{Object.entries(d.totals.split).map(([m, v]) => `${m} ${money(v)}`).join(' · ')}</p>
          <p>Expected cash {money(d.totals.expectedCash)}</p>
          <p>Over / Short {d.totals.overShort === null ? 'not counted' : money(d.totals.overShort)}</p>
        </section>
      ))}
      {preview && questions.map((q) => (
        <label key={q.key + q.field}>Keep which {LABELS[q.field]}?
          <select value={q.values.indexOf(resolutions[q.key]?.[q.field])} disabled={busy} onChange={(e) => answer(q, Number(e.target.value))}>
            <option value={-1} disabled>Choose ({q.date})</option>
            {q.values.map((v, i) => <option key={String(v)} value={i}>{String(v)}</option>)}
          </select>
        </label>
      ))}
      {preview?.menu && (
        <label className={s.check}><input type="checkbox" checked={applyMenu} onChange={(e) => setApplyMenu(e.target.checked)} />
          Also save {preview.menu.items} menu changes from {preview.menu.from}
        </label>
      )}
      {preview && <button disabled={busy || open || !preview.days.length} onClick={commit}>Import</button>}
      <p><Link href="/history">See imported days</Link></p>
    </main>
  );
}
