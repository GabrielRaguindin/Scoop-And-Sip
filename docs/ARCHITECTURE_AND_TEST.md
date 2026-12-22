# Architecture, Persistence & Testing Guide (Next.js JavaScript)

## Folder Blueprint
```text
cafe-dtr-system/
├── src/
│   ├── app/
│   │   ├── layout.jsx
│   │   ├── page.jsx                  # Dashboard / Quick nav
│   │   ├── pos/                      # POS module (page.jsx + pos.module.css)
│   │   ├── purchase-orders/          # PO module (page.jsx + po.module.css)
│   │   ├── petty-cash/               # Petty Cash module (page.jsx + pettyCash.module.css)
│   │   └── report/                   # DTR PDF Preview & Export (page.jsx + report.module.css)
│   ├── lib/
│   │   ├── menuSeed.js               # Extracted Scoop and Sip catalog (PHP)
│   │   ├── storage.js                # localStorage read/write/reset/backup helpers
│   │   └── calculations.js           # Expected cash, totals, Over/Short math
│   └── styles/
│       ├── globals.css               # CSS variables, resets, typography
│       └── print.css                 # @media print rules for A4/Letter PDF export
├── __tests__/
│   ├── calculations.test.js
│   └── storage.test.js
└── e2e/
    ├── pos-flow.spec.js
    └── dtr-export.spec.js