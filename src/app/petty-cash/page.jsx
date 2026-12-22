'use client';
import { useState } from 'react';
import { addRecord } from '@/lib/storage';
import VoidButton from '@/components/VoidButton';
import { useDay, money, when } from '@/lib/useDay';
import s from './pettyCash.module.css';

export default function PettyCashPage() {
  const [day, reload] = useDay();
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    try {
      addRecord('pettyCash', { ...data, amount: Number(data.amount), reason: data.reason.trim(), staff: data.staff.trim() });
      form.reset();
      setError('');
      reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main className={s.page}>
      <h1>Petty cash</h1>
      <form className={s.form} onSubmit={submit}>
        <label>Type<select name="type"><option value="out">Cash out</option><option value="in">Cash in</option></select></label>
        <label>Amount (₱)<input name="amount" type="number" min="0.01" step="0.01" required /></label>
        <label>Reason<input name="reason" required pattern=".*\S.*" /></label>
        <label>Staff name<input name="staff" required pattern=".*\S.*" /></label>
        <button>Add entry</button>
      </form>
      <p role="alert" className={s.error}>{error}</p>
      <div className={s.scroll}>
        <table>
          <thead><tr><th>Entry</th><th>Type</th><th>Amount</th><th>Reason</th><th>Staff</th><th>Void</th></tr></thead>
          <tbody>
            {day?.pettyCash.map((e) => (
              <tr key={e.id} className={e.status === 'voided' ? s.voided : undefined}>
                <td>{e.id}<br /><small>{when(e.timestamp)}</small></td>
                <td>{e.type === 'in' ? 'Cash in' : 'Cash out'}</td>
                <td>{money(e.amount)}</td>
                <td>{e.reason}</td>
                <td>{e.staff}</td>
                <td><VoidButton list="pettyCash" record={e} onDone={reload} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
