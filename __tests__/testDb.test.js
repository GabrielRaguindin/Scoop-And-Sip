import { describe, it, expect } from 'vitest';
import { assertLocalDbUrl } from './helpers/testDb.js';

describe('TEST_DATABASE_URL guard', () => {
  it.each(['postgres://u:p@localhost:5432/db', 'postgres://u:p@127.0.0.1/db'])('allows %s', (url) =>
    expect(assertLocalDbUrl(url)).toBe(url));
  it.each([
    'postgres://u:p@ep-x.ap-southeast-1.aws.neon.tech/db',
    'postgres://u:p@localhost.evil.com/db',
    'postgres://u:p@localhost/db?host=db.example.com',
  ])('refuses %s', (url) => expect(() => assertLocalDbUrl(url)).toThrow('non-local'));
  it('does not print the password', () =>
    expect(() => assertLocalDbUrl('postgres://u:s3cret@db.example.com/db')).toThrow(/^(?!.*s3cret)/));
});
