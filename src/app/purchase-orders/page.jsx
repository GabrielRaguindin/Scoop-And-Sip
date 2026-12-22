'use client';
import { useState } from 'react';
import { addRecord, updateRecord } from '@/lib/storage';
import { poTotal } from '@/lib/calculations';
import VoidButton from '@/components/VoidButton';
import { useDay, money, when } from '@/lib/useDay';
import s from './po.module.css';

export default function PurchaseOrdersPage() {
  const [day, reload] = useDay();
  const [error, setError] = useState('');

  function run(action) {
    try { action(); setError(''); reload(); return true; } catch (e) { setError(e.message); return false; }
  }

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const ok = run(() => addRecord('purchaseOrders', {
      ...data, supplier: data.supplier.trim(), item: data.item.trim(),
      qty: Number(data.qty), unitCost: Number(data.unitCost), status: 'Ordered',
    }));
    if (ok) form.reset();
  }

  return (
    <main className={s.page}>
      <h1>Purchase orders</h1>
      <form className={s.form} onSubmit={submit}>
        <label>Supplier<input name="supplier" required pattern=".*\S.*" /></label>
        <label>Item<input name="item" required pattern=".*\S.*" /></label>
        <label>Quantity<input name="qty" type="number" min="0.01" step="0.01" required /></label>
        <label>Unit cost (₱)<input name="unitCost" type="number" min="0" step="0.01" required /></label>
        <label>Payment source<select name="paymentSource"><option>Drawer Cash</option><option>Owner/Bank Transfer</option></select></label>
        <button>Add order</button>
      </form>
      <p role="alert" className={s.error}>{error}</p>
      <div className={s.scroll}>
        <table>
          <thead><tr><th>Order</th><th>Supplier</th><th>Item</th><th>Qty × cost</th><th>Total</th><th>Paid from</th><th>Status</th><th>Void</th></tr></thead>
          <tbody>
            {day?.purchaseOrders.map((p) => (
              <tr key={p.id} className={p.status === 'voided' ? s.voided : undefined}>
                <td>{p.id}<br /><small>{when(p.timestamp)}</small></td>
                <td>{p.supplier}</td>
                <td>{p.item}</td>
                <td>{p.qty} × {money(p.unitCost)}</td>
                <td>{money(poTotal(p))}</td>
                <td>{p.paymentSource}</td>
                <td>
                  <button disabled={p.status === 'voided'} aria-pressed={p.status === 'Received'} onClick={() => run(() => updateRecord('purchaseOrders', p.id, { status: p.status === 'Received' ? 'Ordered' : 'Received' }))}>{p.status}</button>
                </td>
                <td><VoidButton list="purchaseOrders" record={p} onDone={reload} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
