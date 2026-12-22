import { request } from '@playwright/test';

// Signs one test owner in, so the V1 specs can open the guarded pages.
export default async function globalSetup(config) {
  const { baseURL } = config.projects[0].use;
  const api = await request.newContext({ baseURL, extraHTTPHeaders: { origin: new URL(baseURL).origin } });
  const user = { email: 'e2e-owner@example.test', password: 'e2e-password-only' };
  let res = await api.post('/api/auth/login', { data: user });
  if (res.status() === 401) {
    res = await api.post('/api/auth/signup', { data: { ...user, name: 'E2E Owner', cafeName: 'E2E Cafe', code: process.env.SIGNUP_CODE ?? '' } });
  }
  if (!res.ok()) throw new Error(`E2E sign-in failed (${res.status()}). Check SIGNUP_CODE, DATABASE_URL and migrations.`);
  await api.storageState({ path: 'e2e/.auth/user.json' });
  await api.dispose();
}
