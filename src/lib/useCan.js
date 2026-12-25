'use client';
import { useSyncExternalStore } from 'react';
import { can } from './permissions.js';
import { readRole, subscribe } from './currentUser.js';

// Nothing restricted is allowed until the role is known.
export function useCan() {
  const role = useSyncExternalStore(subscribe, readRole, () => null);
  return (action) => can(role, action);
}
