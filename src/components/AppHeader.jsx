'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './AppHeader.module.css';

const LINKS = [['/pos', 'POS'], ['/purchase-orders', 'Purchase orders'], ['/petty-cash', 'Petty cash'], ['/menu', 'Menu'], ['/report', 'DTR report']];

export default function AppHeader() {
  const path = usePathname();
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        <Image src="/SnSlogo.jpg" alt="" width={56} height={56} priority />
        <strong>Scoop and Sip</strong>
      </Link>
      <nav className={styles.nav}>
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
