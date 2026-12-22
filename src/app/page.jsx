'use client';
import Image from 'next/image';
import Link from 'next/link';
import { summarizeDay, isActive } from '@/lib/calculations';
import { useDay, money } from '@/lib/useDay';
import s from './page.module.css';

const TASKS = [
  ['/purchase-orders', 'Purchase orders', 'Log supplies ordered and received'],
  ['/petty-cash', 'Petty cash', 'Record cash going in or out'],
  ['/menu', 'Menu', 'Change prices or mark items sold out'],
  ['/report', 'Close the day', 'Count cash, save the DTR and reset'],
];

export default function Home() {
  const [day] = useDay();
  const sum = day && summarizeDay(day);

  return (
    <main className={s.page}>
      <section className={s.hero}>
        <Image className={s.logo} src="/SnSlogo.jpg" alt="Scoop and Sip" width={220} height={220} priority />
        <div>
          <h1>Scoop and Sip</h1>
          <p>{day ? `Business date ${day.businessDate}` : 'Loading today’s records…'}</p>
          <Link href="/pos" className={s.start}>Start an order</Link>
        </div>
      </section>

      <dl className={s.today}>
        <div><dt>Sales today</dt><dd data-testid="sales-today">{sum ? money(sum.totalSales) : '—'}</dd></div>
        <div><dt>Transactions</dt><dd>{day ? day.sales.filter(isActive).length : '—'}</dd></div>
        <div><dt>Expected cash in drawer</dt><dd>{sum ? money(sum.expectedCash) : '—'}</dd></div>
      </dl>

      <nav className={s.tasks} aria-label="Daily tasks">
        {TASKS.map(([href, title, hint]) => (
          <Link key={href} href={href}>
            <strong>{title}</strong>
            <span>{hint}</span>
          </Link>
        ))}
      </nav>
    </main>
  );
}
