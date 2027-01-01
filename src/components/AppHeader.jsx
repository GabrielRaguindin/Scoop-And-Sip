'use client';
import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { rememberUser } from '@/lib/currentUser';
import { useCan } from '@/lib/useCan';
import styles from './AppHeader.module.css';

const LINKS = [['/pos', 'POS'], ['/purchase-orders', 'Purchase orders'], ['/petty-cash', 'Petty cash'], ['/menu', 'Menu'], ['/report', 'DTR report']];

export default function AppHeader() {
  const path = usePathname();
  const [user, setUser] = useState(); // undefined: unknown, null: signed out
  const [error, setError] = useState('');
  const allowed = useCan();

  useEffect(() => {
    let current = true;
    fetch('/api/me')
      .then(async (res) => {
        if (res.ok) { const me = await res.json(); if (current) { setUser(me); rememberUser(me); } }
        else if (res.status === 401 && current) { setUser(null); rememberUser(null); }
      })
      .catch(() => {}); // offline: leave the header as it is
    return () => { current = false; };
  }, [path]);

  async function logout() {
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) throw new Error();
      rememberUser(null);
      window.location.assign('/login');
    } catch {
      setError('Log out failed. Check your connection.');
    }
  }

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
        {allowed('manageStaff') && <Link href="/staff" aria-current={path === '/staff' ? 'page' : undefined}>Staff</Link>}
        {allowed('restoreData') && [['/history', 'History'], ['/import', 'Import']].map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>)}
      </nav>
      <div className={styles.account}>
        {user && <><span>{user.name}</span><button onClick={logout}>Log out</button></>}
        {user === null && <Link href="/login">Sign in</Link>}
        {error && <span role="alert">{error}</span>}
      </div>
    </header>
  );
}
