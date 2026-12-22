import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import pg from 'pg';
import { hashPassword } from '../src/lib/server/password.js';

export async function resetPassword(url, email, password) {
  if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set');
  if (!password || password.length < 10 || password.length > 200) throw new Error('Password must be 10 to 200 characters');
  const address = String(email ?? '').trim().toLowerCase();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      "UPDATE users u SET password_hash = $2 WHERE u.email = $1 AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id AND m.role = 'owner') RETURNING id",
      [address, await hashPassword(password)],
    );
    if (!rows[0]) throw new Error(`No owner account for ${address}`);
    await client.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [rows[0].id]);
    await client.query('DELETE FROM login_attempts WHERE starts_with(key, $1)', [`login:${address}|`]);
    await client.query('COMMIT');
  } finally {
    await client.end(); // an open transaction is rolled back here
  }
}

// Typed characters are not echoed to the screen.
function askHidden(question) {
  process.stdout.write(question);
  const muted = new Writable({ write: (_, __, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: !!process.stdin.isTTY });
  return new Promise((resolve) => rl.question('', (answer) => { rl.close(); process.stdout.write('\n'); resolve(answer); }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const password = await askHidden('New password (10+ characters): ');
    await resetPassword(process.env.DATABASE_URL_UNPOOLED, process.argv[2], password);
    console.log('Password changed. Old sessions are signed out.');
  } catch (error) {
    console.error(`Reset failed: ${error.message}`);
    process.exitCode = 1;
  }
}
