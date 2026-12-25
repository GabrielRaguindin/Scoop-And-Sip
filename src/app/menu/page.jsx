'use client';
import { useEffect, useState } from 'react';
import { loadMenu, saveOverride, resetMenu } from '@/lib/storage';
import { useCan } from '@/lib/useCan';
import s from './menu.module.css';

export default function MenuPage() {
  const [menu, setMenu] = useState({ items: [], damaged: false });
  const [message, setMessage] = useState('');
  const allowed = useCan();
  const [version, setVersion] = useState(0); // restores inputs after a rejected edit or reset

  // localStorage is browser-only, so read it after mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMenu(loadMenu()), []);

  function save(item, changes, done) {
    try { saveOverride(item.id, changes); setMessage(done); }
    catch (e) { setMessage(e.message); setVersion((v) => v + 1); }
    setMenu(loadMenu());
  }

  function reset() {
    if (!window.confirm('Discard all price changes and sold-out marks?')) return;
    setMessage(resetMenu({ confirm: true }) ? 'Menu reset' : 'Reset failed');
    setMenu(loadMenu());
    setVersion((v) => v + 1);
  }

  return (
    <main className={s.page}>
      <h1>Menu editor</h1>
      <p>Changes are saved on this device only.</p>
      {menu.damaged && <p role="alert">Saved menu changes are unreadable. A copy was kept; original prices are showing.</p>}
      <p role="status" className={s.status}>{message}</p>
      {[...new Set(menu.items.map((i) => i.category))].map((category) => (
        <section key={category}>
          <h2>{category}</h2>
          {menu.items.filter((i) => i.category === category).map((item) => (
            <div key={`${item.id}-${version}`} className={s.row}>
              <span className={s.name}>{item.name}</span>
              {Object.entries(item.prices).map(([size, price]) => (
                <label key={size}>{size === 'default' ? '₱' : `${size} ₱`}
                  <input disabled={!allowed('changePrice')} type="number" min="1" step="0.01" defaultValue={price} aria-label={`Price: ${item.name} ${size}`}
                    onBlur={(e) => Number(e.target.value) !== price && save(item, { prices: { [size]: Number(e.target.value) } }, `${item.name} price saved`)} />
                </label>
              ))}
              <label><input disabled={!allowed('toggleSoldOut')} type="checkbox" checked={item.soldOut} aria-label={`Sold out: ${item.name}`}
                onChange={(e) => save(item, { soldOut: e.target.checked }, `${item.name} updated`)} /> Sold out</label>
            </div>
          ))}
        </section>
      ))}
      <button disabled={!allowed('changePrice')} onClick={reset}>Reset menu to original</button>
    </main>
  );
}
