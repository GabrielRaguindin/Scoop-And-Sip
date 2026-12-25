import { describe, it, expect } from 'vitest';
import { rememberUser, assertAllowed, stamp } from '../src/lib/currentUser.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const as = (role) => { const s = memory(); rememberUser({ userId: 'u1', name: 'Ben', role }, s); return s; };

describe('cached user', () => {
  it('refuses what the role may not do', () => {
    expect(() => assertAllowed('void', as('shift_lead'))).toThrow('role');
    expect(() => assertAllowed('changePrice', as('cashier'))).toThrow('role');
    expect(() => assertAllowed('void', as('cashier'))).not.toThrow();
  });
  it('does not block helpers when no one is cached', () => expect(() => assertAllowed('void', memory())).not.toThrow());
  it('stamps who did it, and nothing when unknown', () => {
    expect(stamp('voidedBy', as('owner'))).toEqual({ voidedBy: { id: 'u1', name: 'Ben' } });
    expect(stamp('voidedBy', memory())).toEqual({});
  });
  it('forgets on sign out and survives damaged data', () => {
    const s = as('owner');
    rememberUser(null, s);
    expect(stamp('createdBy', s)).toEqual({});
    s.setItem('scoopAndSip:me', '{bad');
    expect(stamp('createdBy', s)).toEqual({});
  });
});
