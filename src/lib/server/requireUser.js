import { getPool } from '../db.js';
import { findSession, readToken } from './session.js';

// For API routes: returns the signed-in member, or null. Answer null with a 401.
export async function requireUser(request, db) {
  const token = readToken(request);
  return token ? findSession(db ?? getPool(), token) : null;
}
