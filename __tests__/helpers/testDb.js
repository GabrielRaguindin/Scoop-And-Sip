import pg from 'pg';

const LOCAL = ['localhost', '127.0.0.1', '::1'];

// DB tests create and drop data, so they only ever run against this machine.
export function assertLocalDbUrl(url) {
  // Ask pg which host it would really use: ?host= and PGHOST can override the URL.
  const { host } = new pg.Client({ connectionString: url });
  if (!LOCAL.includes(host) && !host.startsWith('/')) {
    throw new Error(`Refusing non-local TEST_DATABASE_URL (host: ${host})`);
  }
  return url;
}

export const testDbUrl = process.env.TEST_DATABASE_URL && assertLocalDbUrl(process.env.TEST_DATABASE_URL);
