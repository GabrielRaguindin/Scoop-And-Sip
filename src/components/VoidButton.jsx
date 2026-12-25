'use client';
import { useState } from 'react';
import { voidRecord } from '@/lib/storage';
import { useCan } from '@/lib/useCan';
import s from './VoidButton.module.css';

export default function VoidButton({ list, record, onDone }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const allowed = useCan();

  if (record.status === 'voided') return <small className={s.note}>Voided: {record.voidReason}{record.voidedBy && ` (by ${record.voidedBy.name})`}</small>;
  if (!allowed('void')) return null;
  if (!open) return <button aria-pressed="false" onClick={() => setOpen(true)}>Void</button>;

  function submit(event) {
    event.preventDefault();
    try {
      voidRecord(list, record.id, new FormData(event.currentTarget).get('reason'));
      onDone();
    } catch (e) { setError(e.message); }
  }

  return (
    <form className={s.form} onSubmit={submit}>
      <input name="reason" aria-label="Void reason" placeholder="Reason" required autoFocus />
      <button>Confirm void</button>
      <button type="button" aria-pressed="false" onClick={() => setOpen(false)}>Cancel</button>
      <span role="alert">{error}</span>
    </form>
  );
}
