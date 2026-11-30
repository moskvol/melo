// Isolated PostgreSQL/WASM test. Run with npm exec --package=@electric-sql/pglite -- ...
// PGLITE_MODULE may name an isolated installation; no production database access.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create schema private; create schema cron; create schema net;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
create function private.melo_mfa_ok() returns boolean language sql stable as $$select auth.uid() is not null and coalesce(auth.jwt()->>'aal','')='aal2'$$;
create table public.profiles(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.messages(id uuid primary key,conversation_id uuid,sender_id uuid,deleted_at timestamptz,expires_at timestamptz);
create table public.conversation_members(conversation_id uuid,user_id uuid);
create table public.blocks(blocker_id uuid,blocked_id uuid);
create table private.melo_bans(user_id uuid,revoked_at timestamptz,ends_at timestamptz);
create table private.melo_push_config(singleton boolean,worker_key text);
create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$select 1::bigint$$;
`)
await db.exec(await readFile(new URL('../supabase/migrations/20261130160000_melo_android_fcm.sql', import.meta.url), 'utf8'))
const a = '11111111-1111-4111-8111-111111111111', b = '22222222-2222-4222-8222-222222222222'
const sa = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', sb = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', chat = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const t = 'valid-FCM-device-token-123456789'
await db.exec(`insert into profiles values('${a}'),('${b}'); insert into auth.sessions values('${sa}','${a}',null),('${sb}','${b}',null); insert into conversation_members values('${chat}','${a}'),('${chat}','${b}');`)
async function claims(user = a, session = sa, aal = 'aal2') { await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: user, session_id: session, aal })]) }
async function reject(sql, pattern) { await assert.rejects(() => db.query(sql), pattern) }
const register = `select melo_fcm_register('${t}')`
await claims(a, sa, 'aal1'); await reject(register, /verified session/)
await claims(a, sb); await reject(register, /verified session/)
await claims(); await db.query(register)
assert.equal((await db.query(`select melo_fcm_registered('${t}') as ok`)).rows[0].ok, true)
await claims(b, sb); await reject(register, /already bound/)
await db.query(`select melo_fcm_unregister('${t}')`)
assert.equal((await db.query('select count(*)::int as n from private.melo_fcm_devices')).rows[0].n, 1)
await claims()
let n = 0
async function message() { const id = `dddddddd-dddd-4ddd-8ddd-${String(++n).padStart(12, '0')}`; await db.query(`insert into messages(id,conversation_id,sender_id) values($1,$2,$3)`, [id, chat, b]); return id }
async function jobs() { return Number((await db.query('select count(*)::int as n from private.melo_fcm_jobs')).rows[0].n) }
await message(); assert.equal(await jobs(), 1)
await db.exec(`insert into blocks values('${a}','${b}')`)
assert.equal((await db.query('select * from melo_fcm_claim()')).rows.length, 0); assert.equal(await jobs(), 0)
await message(); assert.equal(await jobs(), 0)
await db.exec('delete from blocks'); await message()
await db.exec(`delete from conversation_members where user_id='${a}'`)
assert.equal((await db.query('select * from melo_fcm_claim()')).rows.length, 0)
await db.exec(`insert into conversation_members values('${chat}','${a}'); insert into private.melo_bans values('${a}',null,now()+interval '1 hour')`)
await message(); assert.equal(await jobs(), 0)
await db.exec('delete from private.melo_bans'); const expired = await message()
await db.query("update messages set expires_at=now()-interval '1 second' where id=$1", [expired])
assert.equal((await db.query('select * from melo_fcm_claim()')).rows.length, 0)
await message(); const row = (await db.query('select * from melo_fcm_claim()')).rows[0]; assert.equal(row.conversation_id, chat)
assert.equal((await db.query('select * from melo_fcm_claim()')).rows.length, 0)
await db.query("select melo_fcm_finish($1,'retry')", [row.job_id]); assert.equal((await db.query('select * from melo_fcm_claim()')).rows.length, 0)
await db.query("select melo_fcm_finish($1,'expired')", [row.job_id]); assert.equal(await jobs(), 0)
await claims(); await db.query(register)
await db.exec(`set role authenticated`)
await reject('select * from private.melo_fcm_devices', /permission denied/)
await reject('select melo_fcm_claim()', /permission denied/)
await db.exec('reset role; set role anon')
await reject(register, /permission denied/)
await db.exec('reset role')
await db.exec(`delete from auth.sessions where id='${sa}'`)
assert.equal((await db.query('select count(*)::int as n from private.melo_fcm_devices')).rows[0].n, 0)
console.log('PASS FCM migration: session/MFA, token ownership, blocks, membership, bans, expiry, claims, retries, RLS privileges, session cascade')
await db.close()
