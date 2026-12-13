import { afterEach, describe, expect, it } from 'vitest';
import { buildRuntimeDatabaseUrl } from './prisma.service';

describe('buildRuntimeDatabaseUrl', () => {
  const prevVercel = process.env.VERCEL;

  afterEach(() => {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
  });

  it('switches Supabase session pooler (:5432) to transaction pooler (:6543) on Vercel', () => {
    process.env.VERCEL = '1';
    const result = buildRuntimeDatabaseUrl(
      'postgresql://postgres.ref:secret123@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres',
    );
    expect(result).toContain('aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres');
    expect(result).toContain('pgbouncer=true');
    expect(result).toContain('connection_limit=3');
    expect(result).toContain('pool_timeout=20');
  });

  it('preserves local PostgreSQL URLs when not on serverless', () => {
    delete process.env.VERCEL;
    const raw = 'postgresql://fintrack:pass@localhost:5432/fintrack?schema=public';
    expect(buildRuntimeDatabaseUrl(raw)).toBe(raw);
  });
});
