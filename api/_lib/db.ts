import { neon } from '@neondatabase/serverless';

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  console.warn('DATABASE_URL o POSTGRES_URL no estan configuradas.');
}

const sql = connectionString ? neon(connectionString) : null;

export async function queryRows<T = Record<string, unknown>>(query: string, params: unknown[] = []) {
  if (!sql) {
    throw new Error('Falta configurar DATABASE_URL o POSTGRES_URL.');
  }

  return sql.query(query, params) as Promise<T[]>;
}
