import { connection } from 'next/server';
import { getPool } from '../../../lib/db.js';

const noStore = { 'Cache-Control': 'no-store' };

export async function GET() {
  await connection(); // with cacheComponents on, this stops the check being prerendered at build
  try {
    await getPool().query('SELECT 1');
    return Response.json({ ok: true }, { headers: noStore });
  } catch (error) {
    console.error('Health check failed:', error.code ?? error.name); // code only, never the URL
    return Response.json({ ok: false }, { status: 503, headers: noStore });
  }
}
