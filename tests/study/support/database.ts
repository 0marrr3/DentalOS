// The real migrations in an in-process Postgres, with minimal stand-ins for Supabase's auth and storage schemas.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'

export const A = '00000000-0000-4000-8000-00000000000a'
export const B = '00000000-0000-4000-8000-00000000000b'

const stubs = `
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:cardinality(string_to_array(name,'/'))-1] $$;
grant usage on schema auth, storage, public to anon, authenticated, service_role;
grant execute on all functions in schema auth, storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to authenticated;
insert into auth.users values ('${A}','a@example.com'),('${B}','b@example.com');`

/** `hardened: false` leaves out the billing migration, which is how the live database is today. */
export async function createDatabase({ hardened = true } = {}) {
  const db = new PGlite()
  await db.exec(stubs)
  await db.exec(readFileSync('supabase/baseline/billing_subscriptions.sql', 'utf8'))
  for (const f of readdirSync('supabase/migrations').sort()) if (hardened || !f.includes('square_billing_hardening')) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))

  /** Runs SQL exactly as a signed-in user (or anon), with row level security on. */
  async function as<T = any>(uid: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
    return db.transaction(async tx => {
      await tx.query(`select set_config('request.uid', $1, true)`, [uid ?? ''])
      await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })
  }
  const setPlan = async (uid: string, status: string, verified: boolean, periodLeft = '20 days') => {
    await db.query('delete from billing_subscriptions where user_id=$1', [uid])
    await db.query(`insert into billing_subscriptions(user_id,account_email,plan_name,square_plan_variation_id,status,initial_payment_verified,environment,current_period_end)
      values ($1,'x@example.com','monthly','SDUBTQXVPFD5F4HOWYQAK2CG',$2,$3,'production', now() + $4::interval)`, [uid, status, verified, periodLeft])
    await db.query(`update billing_settings set entitlement_environment='production'`)
  }
  return { db, as, setPlan }
}
export type TestDatabase = Awaited<ReturnType<typeof createDatabase>>
