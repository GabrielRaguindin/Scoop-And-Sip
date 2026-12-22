# Scoop and Sip: POS and Daily Transaction Record

A lightweight web app for the daily operations of **Scoop and Sip**, a cafe serving ice cream, milk tea, sandwiches, rice meals, waffles, pasta, snacks and floats. It replaces manual notebook reporting with a POS, purchase order and petty cash logs, and a printable Daily Transaction Record (DTR).

## Features

- **Dashboard:** today's sales, transaction count and expected cash in the drawer.
- **POS:** category menu, sizes, drink add-ons, order notes, and `Cash`, `GCash`, `Maya` or `Card` payment tags.
- **Cash and change:** quick amounts, an exact-amount shortcut, and checkout blocked when cash is short.
- **Saved drafts:** an unfinished order stays when you leave the POS page.
- **Purchase orders:** supplier, item, quantity, unit cost, payment source and `Ordered` / `Received` status.
- **Petty cash:** cash-in and cash-out with reason and staff name.
- **Voids:** sales, orders and petty cash entries are voided with a reason and kept on record.
- **Menu editor:** change prices and mark items sold out without editing code.
- **DTR report:** A4 or Letter print/PDF with reconciliation, voided entries and signature lines.
- **Backups:** JSON and CSV export and import, plus an automatic JSON backup at End-of-Day reset.
- **Damaged data guard:** a warning with raw export, restore and reset options.

## Tech Stack

- Next.js (App Router), JavaScript only
- CSS Modules and shared CSS custom properties (no Tailwind)
- Browser `localStorage` (no backend, database or login)
- Vitest for unit tests, Playwright for end-to-end tests

## Getting Started

Requires Node.js 22.18 or newer (current LTS recommended).

```bash
git clone <your-repo-url>
cd <repo-folder>
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Avoid `&` in folder names on Windows, because it breaks npm scripts.

### Running at the shop

```bash
npm run build
npm start
```

The build needs an internet connection to download the Nunito font.

### Opening from another device in development

Add the computer's network IP to `next.config.mjs` (or `next.config.js`), then restart the server:

```js
allowedDevOrigins: ['<your-ip-address>'],
```

## Testing

```bash
npm test                          # unit tests
npx playwright install chromium   # first time on each computer
npx playwright test               # end-to-end tests
```

## Daily Workflow

1. On **DTR report**, set the business date, shift, staff name and opening fund.
2. Record sales, purchase orders and petty cash during the day.
3. Count the drawer and enter the actual cash.
4. Choose **Save as PDF / Print** and open the PDF to check it.
5. Tick the confirmation and **Reset day**. Keep the downloaded JSON backup with the PDF.

## Cash Reconciliation

```
Expected Ending Cash = Opening Fund + Cash Sales - Cash Petty Cash - Cash POs
Over/Short           = Actual Counted Cash - Expected Ending Cash
```

- Cash Petty Cash is cash-out minus cash-in.
- Cash POs are orders paid from `Drawer Cash`, whether `Ordered` or `Received`.
- Voided entries are excluded.

## Data and Backups

**Records live only in one browser, on one device, at one address.**

- Clearing site data erases them, and Incognito windows discard them when closed.
- `localhost` and a network IP are treated as separate storage.
- Pushing or cloning the code does not copy records. Use export and import to move them.
- Restoring a backup replaces the current day, and menu settings if the file includes them.
- Do not commit backup or export files to the repository.

## Project Structure

```
src/
  app/
    page.jsx            Dashboard
    pos/                Point of sale
    purchase-orders/    Purchase order log
    petty-cash/         Petty cash ledger
    menu/               Menu editor
    report/             DTR, backups and reset
  components/           Header, void control, storage guard
  lib/                  Menu seed, storage, calculations, day hook
  styles/               Global tokens and print rules
__tests__/              Unit tests
e2e/                    Playwright tests
public/                 Logo (SnSlogo.jpg)
```

## Branding

| Role | Color |
|---|---|
| Primary (brown) | `#6B4E3D` |
| Secondary (sage) | `#9AA684` |
| Background (cream) | `#F9F6EA` |
| Accent | `#D97B52` |

Keep the circular logo flat, undistorted and in its original colors.

## Known Limitations

- No user accounts or manager PIN: anyone at the device can void entries or change prices.
- Voids record the reason and time, not the staff member.
- No senior citizen or PWD discount handling.
- The DTR and transaction IDs are internal records, not official receipts or invoices.
- One active day at a time, with no built-in history or sales trends.

## Changelog

See [`PROGRESS_LOG.md`](./PROGRESS_LOG.md).
