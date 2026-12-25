// One-off: adds role rules to V1 files. Changes nothing unless every line is found.
import { readFileSync, writeFileSync } from 'node:fs';

const HOOK = "import { useCan } from '@/lib/useCan';\n";
const after = (line, extra) => [line, line + extra];
const disable = (tag, start, rule) => [`<${tag} ${start}`, `<${tag} disabled={!allowed('${rule}')} ${start}`];
const gate = (fn, action) => after(fn, `  assertAllowed('${action}', store);\n`);

const EDITS = {
  'src/lib/storage.js': [
    after("import { changeDue, saleTotal } from './calculations.js';\n", "import { assertAllowed, stamp } from './currentUser.js';\n"),
    after('    timestamp: now.toISOString(),\n', "    ...stamp('createdBy', store),\n"),
    gate('export function voidRecord(list, id, reason, store = browserStore()) {\n', 'void'),
    ['voidedAt: new Date().toISOString() }', "voidedAt: new Date().toISOString(), ...stamp('voidedBy', store) }"],
    after('export function saveOverride(id, changes, store = browserStore()) {\n',
      "  if (changes.prices) assertAllowed('changePrice', store);\n  if ('soldOut' in changes) assertAllowed('toggleSoldOut', store);\n"),
    gate('export function resetMenu({ confirm } = {}, store = browserStore()) {\n', 'changePrice'),
    gate('export function importJSON(json, store = browserStore()) {\n', 'restoreData'),
    gate('export function archiveAndReset({ confirm } = {}, store = browserStore(), now = new Date()) {\n', 'closeDay'),
  ],
  'src/app/menu/page.jsx': [
    ["import s from './menu.module.css';", HOOK + "import s from './menu.module.css';"],
    after("  const [message, setMessage] = useState('');\n", '  const allowed = useCan();\n'),
    disable('input', 'type="number" min="1"', 'changePrice'),
    disable('input', 'type="checkbox" checked={item.soldOut}', 'toggleSoldOut'),
    disable('button', 'onClick={reset}>Reset menu', 'changePrice'),
  ],
  'src/app/report/page.jsx': [
    ["import s from './report.module.css';", HOOK + "import s from './report.module.css';"],
    after('  const [day, reload] = useDay();\n', '  const allowed = useCan();\n'),
    disable('button', 'onClick={() => download(exportJSON(day)', 'exportData'),
    disable('button', String.raw`onClick={() => download('\uFEFF'`, 'exportData'),
    disable('input', 'type="file" accept=".json,.csv"', 'restoreData'),
    disable('fieldset', 'className={s.reset}', 'closeDay'),
    disable('button', 'onClick={() => download(backup.json', 'exportData'),
    disable('button', 'onClick={copyBackup}', 'exportData'),
    ['amount, r.voidReason, when(r.voidedAt)', 'amount, r.voidedBy ? `${r.voidReason} (${r.voidedBy.name})` : r.voidReason, when(r.voidedAt)'],
  ],
  'src/components/StorageGuard.jsx': [
    ["import s from './StorageGuard.module.css';", HOOK + "import s from './StorageGuard.module.css';"],
    after("  const [message, setMessage] = useState('');\n", '  const allowed = useCan();\n'),
    ['disabled={damage.raw === null}', "disabled={damage.raw === null || !allowed('exportData')}"],
    disable('input', 'type="file" accept=".json,.csv"', 'restoreData'),
    disable('button', 'onClick={reset}>Reset day', 'closeDay'),
  ],
  'src/app/layout.jsx': [
    ['<AppHeader />', '<Suspense><AppHeader /></Suspense>'],
    ["import AppHeader", "import { Suspense } from 'react';\nimport AppHeader"],
  ],
};

const output = [];
const missing = [];
for (const [file, edits] of Object.entries(EDITS)) {
  const original = readFileSync(file, 'utf8');
  let text = original.replaceAll('\r\n', '\n');
  for (const [find, replace] of edits) {
    if (find === replace || text.includes(replace)) continue; // already applied
    if (text.split(find).length !== 2) missing.push(`${file}: ${find.trim()}`);
    else text = text.replace(find, () => replace);
  }
  output.push([file, original.includes('\r\n') ? text.replaceAll('\n', '\r\n') : text]);
}
if (missing.length) {
  console.error(`Nothing was changed. These lines were not found exactly once:\n${missing.join('\n')}`);
  process.exit(1);
}
for (const [file, text] of output) writeFileSync(file, text);
console.log(`Updated ${output.length} files.`);
