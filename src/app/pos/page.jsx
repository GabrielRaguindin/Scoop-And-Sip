'use client';
import { useEffect, useState } from 'react';
import VoidButton from '@/components/VoidButton';
import { addRecord, emptyDraft, loadDraft, saveDraft, clearDraft, loadMenu } from '@/lib/storage';
import { PAYMENT_METHODS, lineTotal, saleTotal, changeDue } from '@/lib/calculations';
import { useDay, money, when } from '@/lib/useDay';
import s from './pos.module.css';

const QUICK_CASH = [20, 50, 100, 200, 500, 1000];
const DRINKS = ['Milk Tea', 'Frappe', 'Matcha Series', 'Coffee Frappe', 'Iced Latte', 'Iced Coffee', 'Hot Coffee', 'Hot Choco'];

export default function PosPage() {
  const [day, reload] = useDay();
  const [menu, setMenu] = useState({ items: [], damaged: false });
  const [category, setCategory] = useState('Rice Meals');
  const ADD_ONS = menu.items.filter((i) => i.category === 'Add-ons');
  const CATEGORIES = [...new Set(menu.items.map((i) => i.category))].filter((c) => c !== 'Add-ons');
  const [pick, setPick] = useState(null); // { item, size, addOns }
  const [draft, setDraft] = useState(emptyDraft);
  const [message, setMessage] = useState('');
  const { cart, payment, note, tendered = '' } = draft;
  const total = saleTotal({ items: cart });
  const due = changeDue(total, tendered);
  const cashShort = payment === 'Cash' && due === null;
  // A draft can outlive a price change or sold-out toggle.
  const stale = menu.items.length === 0 ? [] : cart.filter((l) => {
    const item = menu.items.find((i) => i.id === l.menuId);
    return !item || item.soldOut || item.prices[l.size] !== l.unitPrice ||
      l.addOns.some((a) => !ADD_ONS.some((x) => x.name === a.name && !x.soldOut && x.prices.default === a.price));
  });

  useEffect(() => {
    const restore = () => {
      const saved = loadDraft();
      setDraft(saved);
      setMenu(loadMenu());
      if (saved.damaged) setMessage('The unfinished order was unreadable. Please enter it again.');
    };
    restore();
    window.addEventListener('storage', restore);
    return () => window.removeEventListener('storage', restore);
  }, []);

  // Saved on every change, never from an effect, so an empty first render cannot overwrite it.
  function change(update) {
    setDraft((current) => {
      const { damaged, ...next } = { ...current, ...update(current) };
      saveDraft(next);
      return next;
    });
  }
  const setCart = (fn) => change((d) => ({ cart: fn(d.cart) }));

  const open = (item) => setPick({ item, size: Object.keys(item.prices)[0], addOns: [] });
  const toggle = (a) => setPick((p) => ({ ...p, addOns: p.addOns.some((x) => x.id === a.id) ? p.addOns.filter((x) => x.id !== a.id) : [...p.addOns, a] }));

  function addToCart() {
    const { item, size, addOns } = pick;
    setCart((c) => [...c, {
      key: `${Date.now()}-${Math.random()}`, menuId: item.id, name: item.name, category: item.category, size, qty: 1,
      unitPrice: item.prices[size],
      addOns: addOns.map((a) => ({ name: a.name, price: a.prices.default })),
    }]);
    setPick(null);
    setMessage('');
  }

  const changeQty = (key, step) =>
    setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: l.qty + step } : l)).filter((l) => l.qty > 0));

  function checkout() {
    try {
      const sale = addRecord('sales', { paymentMethod: payment, items: cart.map(({ key, ...line }) => line), note: note.trim(), ...(payment === 'Cash' && { cashTendered: Number(tendered) }) });
      clearDraft();
      setDraft(emptyDraft());
      setMessage(`Saved ${sale.id}${sale.changeDue === undefined ? '' : ` · Change ${money(sale.changeDue)}`}`);
      reload();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main className={s.layout}>
      <section>
        <h1>Point of sale</h1>
        {menu.damaged && <p role="alert">Saved menu changes are unreadable. Original prices are showing; check the Menu page before selling.</p>}
        <div className={s.tabs}>
          {CATEGORIES.map((c) => (
            <button key={c} aria-pressed={c === category} onClick={() => { setCategory(c); setPick(null); }}>{c}</button>
          ))}
        </div>

        {pick && (
          <div className={s.picker}>
            <h2>{pick.item.name}</h2>
            <div className={s.tabs}>
              {Object.entries(pick.item.prices).map(([size, price]) => (
                <button key={size} aria-pressed={size === pick.size} onClick={() => setPick({ ...pick, size })}>
                  {size === 'default' ? 'Regular' : size} {money(price)}
                </button>
              ))}
            </div>
            {DRINKS.includes(pick.item.category) && (
              <div className={s.tabs}>
                {ADD_ONS.map((a) => (
                  <button key={a.id} disabled={a.soldOut} aria-pressed={pick.addOns.some((x) => x.id === a.id)} onClick={() => toggle(a)}>
                    + {a.name} {a.soldOut ? '(sold out)' : money(a.prices.default)}
                  </button>
                ))}
              </div>
            )}
            <div className={s.tabs}>
              <button onClick={addToCart}>Add to order</button>
              <button aria-pressed="false" onClick={() => setPick(null)}>Cancel</button>
            </div>
          </div>
        )}

        <div className={s.grid}>
          {menu.items.filter((i) => i.category === category).map((i) => (
            <button key={i.id} className={s.item} disabled={i.soldOut} onClick={() => open(i)}>
              <span>{i.name}</span>
              {i.soldOut && <strong>Sold out</strong>}
              <small>{Object.values(i.prices).map(money).join(' / ')}</small>
            </button>
          ))}
        </div>
      </section>

      <aside className={s.cart}>
        <h2>Current order</h2>
        {cart.length === 0 && <p>Tap a menu item to start an order.</p>}
        {cart.map((l) => (
          <div key={l.key} className={s.line}>
            <span>
              {l.name} {l.size !== 'default' && l.size}
              <small>{l.addOns.map((a) => a.name).join(', ')}</small>
            </span>
            <button aria-label={`Less ${l.name}`} onClick={() => changeQty(l.key, -1)}>−</button>
            <b>{l.qty}</b>
            <button aria-label={`More ${l.name}`} onClick={() => changeQty(l.key, 1)}>+</button>
            <span>{money(lineTotal(l))}</span>
          </div>
        ))}
        <p className={s.total}>Total {money(total)}</p>
        <div className={s.tabs}>
          {PAYMENT_METHODS.map((m) => (
            <button key={m} aria-pressed={m === payment} onClick={() => change(() => ({ payment: m }))}>{m}</button>
          ))}
        </div>
        {payment === 'Cash' && (
          <div>
            <label className={s.note}>Cash tendered (₱)
              <input type="number" min="0" step="0.01" inputMode="decimal" value={tendered} onChange={(e) => change(() => ({ tendered: e.target.value }))} />
            </label>
            <div className={s.tabs}>
              <button aria-pressed="false" onClick={() => change(() => ({ tendered: String(total) }))}>Exact</button>
              {QUICK_CASH.map((n) => <button key={n} aria-pressed="false" onClick={() => change(() => ({ tendered: String(n) }))}>₱{n}</button>)}
            </div>
            <p role="status" aria-label="Change" className={s.total}>
              {due !== null ? `Change due ${money(due)}` : tendered === '' ? 'Enter cash received' : `Short by ${money(total - Number(tendered))}`}
            </p>
          </div>
        )}
        {stale.length > 0 && <p role="alert">Remove and re-add (sold out or price changed): {stale.map((l) => l.name).join(', ')}</p>}
        <label className={s.note}>Order note<input value={note} onChange={(e) => change(() => ({ note: e.target.value }))} /></label>
        <button aria-pressed="false" disabled={!cart.length && !note && !payment} onClick={() => { clearDraft(); setDraft(emptyDraft()); }}>Clear draft</button>
        <button disabled={!cart.length || !payment || cashShort || stale.length > 0} onClick={checkout}>Complete sale</button>
        <p role="status">{message}</p>

        <h2>Today’s sales</h2>
        {day?.sales.slice().reverse().map((sale) => (
          <div key={sale.id} className={sale.status === 'voided' ? s.voided : undefined}>
            <b>{money(saleTotal(sale))}</b> {sale.paymentMethod}
            <small className={s.meta}>{sale.id} · {when(sale.timestamp)}</small>
            {sale.cashTendered !== undefined && <small className={s.meta}>Tendered {money(sale.cashTendered)} · Change {money(sale.changeDue)}</small>}
            {sale.note && <small className={s.meta}>Note: {sale.note}</small>}
            <VoidButton list="sales" record={sale} onDone={reload} />
          </div>
        ))}
      </aside>
    </main>
  );
}
