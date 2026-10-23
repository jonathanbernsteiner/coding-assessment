import postgres from "postgres";

/** Supavisor in session mode: DDL and catalog reads work, and the Mac needs no IPv6 route. */
const DEFAULT_POOLER_HOST = "aws-0-us-east-1.pooler.supabase.com";
const SESSION_PORT = 5432;

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is missing; the Supabase tests read it from .env.local`);
  return value;
}

/** Runs `work` on a direct Postgres connection (service tests only: DDL and catalog checks). */
export async function withDatabase<T>(work: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres({
    host: process.env.SUPABASE_POOLER_HOST ?? DEFAULT_POOLER_HOST,
    port: SESSION_PORT,
    database: "postgres",
    username: `postgres.${required("SUPABASE_PROJECT_REF")}`,
    password: required("SUPABASE_DB_PASSWORD"),
    ssl: "require",
    max: 1,
    onnotice: () => {},
  });
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

export function supabaseCredentials(): { readonly url: string; readonly serviceRoleKey: string } {
  return { url: required("SUPABASE_URL"), serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY") };
}
