import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@fintrack/db';

/**
 * Optimizes PostgreSQL connection URL for Serverless (Vercel) + Supabase Supavisor:
 * - Upgrades Supabase Session mode (:5432, 15-conn limit -> EMAXCONNSESSION) to
 *   Transaction mode (:6543?pgbouncer=true) for serverless runtime queries.
 * - Caps Prisma's per-instance pool to connection_limit=1 on serverless so multiple
 *   warm function instances never exhaust PostgreSQL max_connections.
 */
export function buildRuntimeDatabaseUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  try {
    const parsed = new URL(rawUrl);
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const isSupabasePooler = parsed.hostname.endsWith('.pooler.supabase.com');

    if (isSupabasePooler && (isServerless || parsed.port === '6543')) {
      parsed.port = '6543';
      if (!parsed.searchParams.has('pgbouncer')) {
        parsed.searchParams.set('pgbouncer', 'true');
      }
    }

    if (isServerless || isSupabasePooler) {
      if (!parsed.searchParams.has('connection_limit')) {
        // Supabase Transaction Pooler (:6543) supports 200+ concurrent clients and releases
        // connections per query, so 3 parallel connections prevent query serialization
        // while staying lightweight across serverless instances.
        const defaultLimit = parsed.port === '6543' ? '3' : isServerless ? '1' : '3';
        parsed.searchParams.set('connection_limit', defaultLimit);
      }
      if (!parsed.searchParams.has('pool_timeout')) {
        parsed.searchParams.set('pool_timeout', '20');
      }
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const runtimeUrl = buildRuntimeDatabaseUrl(process.env.DATABASE_URL);
    super({
      ...(runtimeUrl ? { datasources: { db: { url: runtimeUrl } } } : {}),
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }

  async onModuleInit(): Promise<void> {
    // On Vercel serverless, connect lazily on first query so CORS preflight (OPTIONS)
    // and health checks never crash cold starts if the DB pool is momentarily busy.
    if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
      await this.$connect();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
