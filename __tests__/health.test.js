import { describe, it, expect, vi } from 'vitest';

vi.mock('next/server', () => ({ connection: async () => {} })); // needs a live request otherwise

describe('GET /api/health', () => {
  it('returns 503 without leaking the connection string', async () => {
    process.env.DATABASE_URL = 'postgres://admin:s3cret@127.0.0.1:1/db';
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { GET } = await import('../src/app/api/health/route.js');
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: false });
    expect(JSON.stringify(log.mock.calls)).not.toContain('s3cret');
  });
});
