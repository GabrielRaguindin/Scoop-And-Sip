'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { updateDay, archiveAndReset, loadLastBackup, exportJSON, exportCSV, importJSON, importCSV } from '@/lib/storage';
import { summarizeDay, saleTotal, poTotal, isActive } from '@/lib/calculations';
import { useDay, money, when } from '@/lib/useDay';
import { useCan } from '@/lib/useCan';
import s from './report.module.css';
import '@/styles/print.css';

const signed = (n) => (n < 0 ? `-${money(-n)}` : money(n));

function Table({ title, head, rows }) {
  return (
    <section>
      <h2>{title}</h2>
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(([key, ...cells]) => <tr key={key}>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={head.length}>No entries</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

export default function ReportPage() {
  const [day, reload] = useDay();
  const allowed = useCan();
  const [message, setMessage] = useState('');
  const [savedCopy, setSavedCopy] = useState(''); // records as they were when ticked
  const [version, setVersion] = useState(0); // remounts inputs after import or reset

  const [backup, setBackup] = useState(null);
  // localStorage is browser-only, so read it after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setBackup(loadLastBackup()), []);

  if (!day) return <main className={s.page}>Loading…</main>;
  const sum = summarizeDay(day);
  const sales = day.sales.filter(isActive);
  const voided = [
    ...day.sales.map((r) => ['Sale', r, money(saleTotal(r))]),
    ...day.purchaseOrders.map((r) => ['Purchase order', r, money(poTotal(r))]),
    ...day.pettyCash.map((r) => [`Petty cash ${r.type}`, r, money(r.amount)]),
  ].filter(([, r]) => !isActive(r));
  const saved = savedCopy === exportJSON(day);

  function run(action, done = '') {
    try { action(); setMessage(done); reload(); } catch (e) { setMessage(e.message); }
  }

  const field = (label, key, type = 'text') => (
    <label>{label}
      <input
        type={type} defaultValue={day[key] ?? ''} min="0" step="0.01"
        onChange={(e) => {
          const { value } = e.target;
          if (type === 'date' && !value) return;
          const next = type !== 'number' ? value : value === '' ? (key === 'actualCash' ? null : 0) : Math.max(0, Number(value));
          run(() => updateDay({ [key]: next }));
        }}
      />
    </label>
  );

  function download(content, name, mime) {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const fileName = (extension) => `scoop-and-sip-${day.businessDate}.${extension}`;

  async function copyBackup() {
    try { await navigator.clipboard.writeText(backup.json); setMessage('Backup copied'); }
    catch { setMessage('Copy is blocked here. Use Download last backup.'); }
  }

  async function restore(event) {
    const input = event.target;
    const file = input.files[0];
    if (file && window.confirm('Replace today’s records (and menu settings, if included) with this backup?')) {
      const text = await file.text();
      run(() => (file.name.toLowerCase().endsWith('.csv') ? importCSV : importJSON)(text), 'Backup restored');
      setVersion((v) => v + 1);
    }
    input.value = '';
  }

  function print() {
    const title = document.title;
    document.title = `DTR-${day.businessDate}`; // default PDF filename
    window.print();
    document.title = title;
  }

  function reset() {
    if (!window.confirm('End of day: permanently clear today’s records? Make sure the PDF is saved.')) return;
    run(() => {
      const next = archiveAndReset({ confirm: true });
      download(next.json, next.name, 'application/json');
      setBackup(next);
    }, 'Day cleared. Check your Downloads for the backup file; if it is missing, use the buttons below.');
    setVersion((v) => v + 1);
  }

  return (
    <main className={s.page}>
      <div className={`${s.controls} no-print`} key={version}>
        <div className={s.fields}>
          {field('Business date', 'businessDate', 'date')}
          {field('Shift', 'shift')}
          {field('Prepared by', 'preparedBy')}
          {field('Opening fund (₱)', 'openingFund', 'number')}
          {field('Actual counted cash (₱)', 'actualCash', 'number')}
        </div>
        <div className={s.actions}>
          <button onClick={print}>Save as PDF / Print</button>
          <button disabled={!allowed('exportData')} onClick={() => download(exportJSON(day), fileName('json'), 'application/json')}>Export JSON</button>
          <button disabled={!allowed('exportData')} onClick={() => download('\uFEFF' + exportCSV(day), fileName('csv'), 'text/csv')}>Export CSV</button>
          <label>Import backup<input disabled={!allowed('restoreData')} type="file" accept=".json,.csv" onChange={restore} /></label>
        </div>
        <fieldset disabled={!allowed('closeDay')} className={s.reset}>
          <legend>End of day</legend>
          <p>Save the PDF first. Reset permanently clears today’s records from this browser.</p>
          <label><input type="checkbox" checked={saved} onChange={(e) => setSavedCopy(e.target.checked ? exportJSON(day) : '')} /> I saved the DTR PDF and checked that it opens</label>
          <button disabled={!saved} onClick={reset}>Reset day</button>
        </fieldset>
        <p role="status">{message}</p>
        {backup && (
          <div className={s.actions}>
            <span>{backup.name}</span>
            <button disabled={!allowed('exportData')} onClick={() => download(backup.json, backup.name, 'application/json')}>Download last backup</button>
            <button disabled={!allowed('exportData')} onClick={copyBackup}>Copy backup text</button>
          </div>
        )}
      </div>

      <article className={s.sheet}>
        <header className={s.head}>
          <Image src="/SnSlogo.jpg" alt="Scoop and Sip logo" width={88} height={88} priority />
          <div>
            <h1>Scoop and Sip</h1>
            <p>Daily Transaction Record</p>
          </div>
          <dl>
            <dt>Date</dt><dd>{day.businessDate}</dd>
            <dt>Shift</dt><dd>{day.shift || '—'}</dd>
            <dt>Prepared by</dt><dd>{day.preparedBy || '—'}</dd>
            <dt>Opening fund</dt><dd>{money(day.openingFund)}</dd>
          </dl>
        </header>

        <Table title="Sales summary" head={['Payment', 'Amount']} rows={[
          ...Object.entries(sum.split).map(([m, v]) => [m, m, money(v)]),
          ['total', `Total (${sales.length} transactions)`, money(sum.totalSales)],
        ]} />
        <Table title="Itemized sales" head={['Transaction', 'Items', 'Payment', 'Total']} rows={sales.map((x) => [
          x.id,
          <>{x.id}<br />{when(x.timestamp)}</>,
          x.items.map((i, n) => (
            <div key={n}>
              {i.qty} × {i.name}{i.size !== 'default' && ` (${i.size})`}
              {i.addOns?.length > 0 && ` + ${i.addOns.map((a) => a.name).join(', ')}`}
            </div>
          )),
          <>{x.paymentMethod}{x.cashTendered !== undefined && <><br />Tendered {money(x.cashTendered)}<br />Change {money(x.changeDue)}</>}</>,
          money(saleTotal(x)),
        ])} />
        <Table title="Purchase orders" head={['Order', 'Supplier', 'Item', 'Qty × cost', 'Total', 'Paid from', 'Status']} rows={day.purchaseOrders.filter(isActive).map((p) => [
          p.id, p.id, p.supplier, p.item, `${p.qty} × ${money(p.unitCost)}`, money(poTotal(p)), p.paymentSource, p.status,
        ])} />
        <Table title="Petty cash ledger" head={['Entry', 'Type', 'Amount', 'Reason', 'Staff']} rows={day.pettyCash.filter(isActive).map((e) => [
          e.id, <>{e.id}<br />{when(e.timestamp)}</>, e.type === 'in' ? 'Cash in' : 'Cash out', money(e.amount), e.reason, e.staff,
        ])} />

        <Table title="Voided entries" head={['Entry', 'Type', 'Amount', 'Reason', 'Voided at']} rows={voided.map(([type, r, amount]) => [
          r.id, r.id, type, amount, r.voidedBy ? `${r.voidReason} (${r.voidedBy.name})` : r.voidReason, when(r.voidedAt),
        ])} />

        <div className={s.keep}>
        <section>
          <h2>Cash reconciliation</h2>
          <dl className={s.recon}>
            <dt>Opening fund</dt><dd>{money(day.openingFund)}</dd>
            <dt>Add cash sales</dt><dd>{money(sum.split.Cash)}</dd>
            <dt>Less net petty cash</dt><dd>{signed(sum.cashPettyCash)}</dd>
            <dt>Less drawer cash POs</dt><dd>{money(sum.cashPurchaseOrders)}</dd>
            <dt>Expected ending cash</dt><dd data-testid="expected">{signed(sum.expectedCash)}</dd>
            <dt>Actual counted cash</dt><dd>{sum.overShort === null ? 'Not counted' : money(day.actualCash)}</dd>
            <dt>Over / Short</dt>
            <dd data-testid="variance">{sum.overShort === null ? '—' : `${signed(sum.overShort)} ${sum.overShort < 0 ? 'Short' : sum.overShort > 0 ? 'Over' : 'Balanced'}`}</dd>
          </dl>
        </section>

        <div className={s.signatures}>
          <p>Cashier signature over printed name</p>
          <p>Manager signature over printed name</p>
        </div>
        </div>
      </article>
    </main>
  );
}
