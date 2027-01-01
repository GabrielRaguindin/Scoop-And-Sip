'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useCan } from '@/lib/useCan';
import { money, when } from '@/lib/useDay';
import { summarizeDay, saleTotal, poTotal, isActive } from '@/lib/calculations';
import report from '../report/report.module.css';
import s from './history.module.css';
import '@/styles/print.css';

const signed = (n) => (n < 0 ? `-${money(-n)}` : money(n));

async function load(url) {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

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

function Sheet({ day }) {
  const sum = summarizeDay(day);
  const sales = day.sales.filter(isActive);
  const voided = [
    ...day.sales.map((r) => ['Sale', r, saleTotal(r)]),
    ...day.purchaseOrders.map((r) => ['Purchase order', r, poTotal(r)]),
    ...day.pettyCash.map((r) => [`Petty cash ${r.type}`, r, r.amount]),
  ].filter(([, r]) => !isActive(r));
  return (
    <article className={report.sheet}>
      <header className={report.head}>
        <Image src="/SnSlogo.jpg" alt="Scoop and Sip logo" width={88} height={88} />
        <div><h1>Scoop and Sip</h1><p>Daily Transaction Record</p></div>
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
          <div key={n}>{i.qty} × {i.name}{i.size && i.size !== 'default' && ` (${i.size})`}{i.addOns?.length > 0 && ` + ${i.addOns.map((a) => a.name).join(', ')}`}</div>
        )),
        x.paymentMethod,
        money(saleTotal(x)),
      ])} />
      <Table title="Purchase orders" head={['Order', 'Supplier', 'Item', 'Qty × cost', 'Total', 'Paid from', 'Status']} rows={day.purchaseOrders.filter(isActive).map((p) => [
        p.id, p.id, p.supplier, p.item, `${p.qty} × ${money(p.unitCost)}`, money(poTotal(p)), p.paymentSource, p.status,
      ])} />
      <Table title="Petty cash ledger" head={['Entry', 'Type', 'Amount', 'Reason', 'Staff']} rows={day.pettyCash.filter(isActive).map((e) => [
        e.id, <>{e.id}<br />{when(e.timestamp)}</>, e.type === 'in' ? 'Cash in' : 'Cash out', money(e.amount), e.reason, e.staff,
      ])} />
      <Table title="Voided entries" head={['Entry', 'Type', 'Amount', 'Reason', 'Voided at']} rows={voided.map(([type, r, amount]) => [
        r.id, r.id, type, money(amount), r.voidedBy ? `${r.voidReason} (${r.voidedBy.name})` : r.voidReason, when(r.voidedAt),
      ])} />
      <div className={report.keep}>
        <section>
          <h2>Cash reconciliation</h2>
          <dl className={report.recon}>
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
        <div className={report.signatures}>
          <p>Cashier signature over printed name</p>
          <p>Manager signature over printed name</p>
        </div>
      </div>
    </article>
  );
}

export default function HistoryPage() {
  const allowed = useCan();
  const owner = allowed('restoreData');
  const [days, setDays] = useState(null);
  const [day, setDay] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (owner) load('/api/history').then((d) => setDays(d.days)).catch((e) => setMessage(e.message));
  }, [owner]);

  const openDay = (id) => load(`/api/history?id=${id}`).then((d) => setDay(d.day)).catch((e) => setMessage(e.message));

  function print() {
    const title = document.title;
    document.title = `DTR-${day.businessDate}`;
    window.print();
    document.title = title;
  }

  if (!owner) return <main className={s.page}><h1>History</h1><p>Only the owner can see past days.</p></main>;

  return (
    <main className={s.page}>
      <div className="no-print">
        <h1>History</h1>
        <p role="status">{message || (days === null ? 'Loading…' : days.length ? '' : 'No days imported yet')}</p>
        <ul className={s.list}>
          {days?.map((d) => (
            <li key={d.id}>
              <button onClick={() => openDay(d.id)}>{d.date} {d.shift} · {money(d.totalSales)} · {d.overShort === null ? 'not counted' : `Over/Short ${signed(d.overShort)}`}</button>
            </li>
          ))}
        </ul>
        {day && <button onClick={print}>Save as PDF / Print</button>}
      </div>
      {day && <Sheet day={day} />}
    </main>
  );
}
