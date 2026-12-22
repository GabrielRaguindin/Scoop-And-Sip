const WINDOW_MINUTES = 15;

// Counts this attempt first, so parallel requests cannot slip past the limit.
export async function hit(db, key, limit) {
  const { rows } = await db.query(
    `INSERT INTO login_attempts AS a (key, count) VALUES ($1, 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN a.window_start < now() - make_interval(mins => $2) THEN 1 ELSE a.count + 1 END,
       window_start = CASE WHEN a.window_start < now() - make_interval(mins => $2) THEN now() ELSE a.window_start END
     RETURNING count`,
    [key, WINDOW_MINUTES],
  );
  return rows[0].count <= limit;
}

export const clear = (db, key) => db.query('DELETE FROM login_attempts WHERE key = $1', [key]);
export const refund = (db, key) => db.query('UPDATE login_attempts SET count = greatest(count - 1, 0) WHERE key = $1', [key]);
