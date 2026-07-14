import { validateEnv } from './env.schema';

describe('validateEnv', () => {
  const base = {
    DATABASE_URL: 'postgresql://cade:cade_secret@localhost:5432/cade',
    NODE_ENV: 'development',
  };

  it('accepts valid env in development with dev fallback secrets', () => {
    const result = validateEnv(base);
    expect(result.DATABASE_URL).toBe(base.DATABASE_URL);
    expect(result.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it('rejects production without JWT_SECRET', () => {
    expect(() =>
      validateEnv({ ...base, NODE_ENV: 'production' }),
    ).toThrow(/Environment validation failed/);
  });

  it('accepts production with proper secrets', () => {
    const result = validateEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
    });
    expect(result.NODE_ENV).toBe('production');
  });
});
