import { can } from './permissions.js';

// The signed-in user, kept so that role rules still apply offline. Screen rules only: the server checks its own.
const KEY = 'scoopAndSip:me';
const browserStore = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };

function read(store = browserStore()) {
  try { return JSON.parse(store.getItem(KEY)); } catch { return null; }
}

export function rememberUser(user, store = browserStore()) {
  try {
    if (user) store.setItem(KEY, JSON.stringify({ userId: user.userId, name: user.name, role: user.role }));
    else store.removeItem(KEY);
  } catch { /* storage blocked: restricted controls stay disabled */ }
  globalThis.dispatchEvent?.(new Event('sns-user'));
}

export const readRole = () => read()?.role ?? null;

export function subscribe(notify) {
  const events = ['sns-user', 'storage'];
  events.forEach((e) => window.addEventListener(e, notify));
  return () => events.forEach((e) => window.removeEventListener(e, notify));
}

export function assertAllowed(action, store) {
  const user = read(store);
  if (user && !can(user.role, action)) throw new Error('Your role does not allow this');
}

export function stamp(field, store) {
  const user = read(store);
  return user ? { [field]: { id: user.userId, name: user.name } } : {};
}
