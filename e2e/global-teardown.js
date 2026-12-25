import pg from 'pg';

// Removes what the tests created. Only addresses ending in .test, which no real person can have.
export default async function globalTeardown() {
  if (!process.env.DATABASE_URL) return;
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query("SELECT DISTINCT m.workspace_id AS id FROM memberships m JOIN users u ON u.id = m.user_id WHERE u.email LIKE '%@example.test'");
    await client.query("DELETE FROM users WHERE email LIKE '%@example.test'"); // memberships, sessions and invites go with them
    await client.query('DELETE FROM workspaces w WHERE w.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.workspace_id = w.id)', [rows.map((r) => r.id)]);
    await client.query("DELETE FROM login_attempts WHERE key LIKE '%@example.test|%'");
    await client.query('COMMIT');
  } finally {
    await client.end();
  }
}
