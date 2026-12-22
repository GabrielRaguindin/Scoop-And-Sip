import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '../src/lib/server/password.js';

describe('scrypt passwords', () => {
  it('verifies the right password and rejects a wrong one', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(stored).toMatch(/^scrypt\$/);
    expect(stored).not.toContain('correct');
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
    expect(await verifyPassword('correct horse batterz', stored)).toBe(false);
  });
  it('salts each hash differently', async () =>
    expect(await hashPassword('same password')).not.toBe(await hashPassword('same password')));
  it.each(['', 'plain', 'scrypt$1$2', null])('rejects the malformed hash %j', async (stored) =>
    expect(await verifyPassword('anything', stored)).toBe(false));
});
