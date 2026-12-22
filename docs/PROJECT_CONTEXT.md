# Scoop and Sip — Project Context

Lightweight web-based cafe operations system for **Scoop and Sip** (ice cream, milk tea, sandwiches, rice meals, waffles, pasta, snacks, floats, and add-ons)[cite: 1, 2, 3].

## Scope (V1)
- **POS:** Menu grid, size/variant & add-on selection, payment tags (`Cash`, e-wallets like `GCash`/`Maya`, `Card`), timestamped transaction IDs.
- **Purchase Orders (PO):** Supplier, item, quantity, unit cost, payment source (`Drawer Cash` vs. `Owner/Bank Transfer`), status (`Ordered` / `Received`).
- **Petty Cash:** Cash-in/cash-out entries (amount, reason/category, staff name, timestamp).
- **Daily Transaction Record (DTR):** Exportable/print-ready PDF (A4/Letter) replacing manual notebook logging, plus JSON/CSV backup/restore and End-of-Day reset.

## Stack & Constraints
- **Framework:** Next.js (App Router, **JavaScript** `*.js` / `*.jsx` — no TypeScript).
- **Styling:** Handwritten CSS Modules (`*.module.css`), shared CSS custom properties, `@media print` rules. No Tailwind CSS.
- **Runtime:** Browser-first web workflow (no backend, DB, or auth in V1).

## Brand Identity
- **Espresso Brown (Primary):** `#6B3E1E`
- **Sage Green (Secondary):** `#9AA684`
- **Warm Cream (Background):** `#F9F6EA`
- **Peach Accent (Accent):** `#E59A6B`
- **Logo:** Circular emblem (`image_b70858.jpg`) — keep flat, unwarped, and un-recolored[cite: 1].