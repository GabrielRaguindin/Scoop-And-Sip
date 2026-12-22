export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export const fail = (status, error) => json({ error }, status);

// Browsers send Origin on every POST, so a missing or foreign one is refused.
export function sameOrigin(request) {
  try { return new URL(request.headers.get('origin')).host === request.headers.get('host'); } catch { return false; }
}

export async function readBody(request) {
  try { return (await request.json()) ?? {}; } catch { return {}; }
}

// Vercel sets this header itself; elsewhere a client could fake it.
export const clientIp = (request) => request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
