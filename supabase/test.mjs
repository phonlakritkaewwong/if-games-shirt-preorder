// ทดสอบกฎความปลอดภัยใน schema.sql บน Postgres จำลอง (PGlite): npm test
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
// จำลองส่วนของ Supabase ที่ schema อ้างถึง
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key);
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('test.jwt', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text, metadata jsonb);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  -- เหมือนโปรเจกต์ใหม่: ไม่มีสิทธิ์ให้อัตโนมัติ schema.sql ต้อง grant เอง
  alter default privileges revoke execute on functions from public;
`)
await db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))

const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`
const A = id(1), B = id(2), ADMIN = id(3), OUT = id(4), SHIRT = id(5), PROMO = id(6), ENDED = id(7), WHITE = id(8), MIX = id(9), FREE = id(10), AMT = id(11)
const emails = { [A]: '99900001@go.buu.ac.th', [B]: '99900002@go.buu.ac.th', [ADMIN]: '99900003@go.buu.ac.th', [OUT]: 'x@gmail.com' }
await db.exec(`
  insert into auth.users values ('${A}'),('${B}'),('${ADMIN}'),('${OUT}');
  insert into public.admins values ('${ADMIN}');
  insert into public.products (id, name, price, sizes) values ('${SHIRT}', 'เสื้อ', 300, '{S,M}');
  insert into public.products (id, name, price, sizes, sale_start, sale_end)
    values ('${ENDED}', 'หมดเวลา', 300, '{S}', now() - interval '2 day', now() - interval '1 day');
  insert into public.products (id, name, price, sizes) values ('${WHITE}', 'เสื้อขาว', 200, '{S}');
  insert into public.promotions (id, product_ids, label, min_qty, percent) values ('${PROMO}', array['${SHIRT}']::uuid[], '2 ลด 50%', 2, 50);
`)

const as = async (user, sql, params) => {
  const jwt = user ? { sub: user, email: emails[user], app_metadata: { provider: 'google' } } : {}
  await db.query(`select set_config('test.jwt', $1, false)`, [JSON.stringify(jwt)])
  await db.exec(`set role ${user ? 'authenticated' : 'anon'}`)
  try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role') }
}
const upload = (user, name, etag) => as(user,
  `insert into storage.objects values ('slips', $1, $2)`, [name, { eTag: etag }])
const profile = user => as(user,
  `insert into public.profiles (user_id, full_name, phone, major, year, student_id, contact)
   values ($1, 'ทดสอบ', '0812345678', 'SE', 1, '99999999', 'line')`, [user])
const order = (user, items, promos, slip, total, ref = null) => as(user,
  'select public.place_order($1, $2, $3, $4, $5) as id', [JSON.stringify(items), promos, slip, total, ref])
const two = [{ product_id: SHIRT, size: 'S', qty: 1 }, { product_id: SHIRT, size: 'M', qty: 1 }]
const one = [{ product_id: SHIRT, size: 'S', qty: 1 }]

await profile(A)
await profile(B)
await assert.rejects(profile(OUT), /row-level security/)
assert.equal((await as(A, 'select student_id from public.profiles'))[0].student_id, '99900001')

await upload(A, `${A}/1.jpg`, 'h1')
await upload(A, `${A}/2.jpg`, 'h1')
await upload(A, `${A}/3.jpg`, 'h3')
await upload(B, `${B}/1.jpg`, 'h4')
await assert.rejects(upload(B, `${A}/x.jpg`, 'h9'), /row-level security/)

await assert.rejects(order(A, two, [PROMO], `${A}/1.jpg`, 1), /price_changed/)
await assert.rejects(order(A, one, [PROMO], `${A}/1.jpg`, 150), /promo_not_met/)
await assert.rejects(order(A, [{ product_id: ENDED, size: 'S', qty: 1 }], [], `${A}/1.jpg`, 300), /not_on_sale/)
await assert.rejects(order(A, [{ product_id: SHIRT, size: 'XXL', qty: 1 }], [], `${A}/1.jpg`, 300), /bad_size/)
await assert.rejects(order(A, [{ product_id: SHIRT, size: 'S', qty: -1 }], [], `${A}/1.jpg`, -300), /bad_qty/)
await assert.rejects(order(B, one, [], `${A}/1.jpg`, 300), /slip_missing/)
const [{ id: orderId }] = await order(A, two, [PROMO], `${A}/1.jpg`, 300)
await assert.rejects(order(A, one, [], `${A}/2.jpg`, 300), /slip_used/)
await assert.rejects(order(null, one, [], `${A}/3.jpg`, 300), /permission denied/)

// คนอื่นมองไม่เห็นและแก้ไม่ได้
for (const table of ['orders', 'order_items', 'audit_log']) {
  assert.equal((await as(B, `select * from public.${table}`)).length, 0, table)
}
assert.equal((await as(B, `select * from storage.objects where name like '${A}/%'`)).length, 0)
await assert.rejects(as(A, `update public.orders set status = 'completed'`), /permission denied/)
await assert.rejects(as(A, `insert into public.admins values ('${A}')`), /permission denied/)
await assert.rejects(as(A, `select public.write_log('x', null)`), /permission denied/)
await assert.rejects(as(A, `select public.set_order_status('{${orderId}}', 'completed')`), /not_allowed/)
await assert.rejects(as(A, `select public.admin_list_orders()`), /not_allowed/)
await as(A, `update public.products set price = 1`)
assert.equal((await db.query('select price from public.products where id = $1', [SHIRT])).rows[0].price, 300)

// สิทธิ์ที่หน้าเว็บต้องใช้จริง
for (const table of ['products', 'promotions', 'settings']) await as(null, `select * from public.${table}`)
await as(A, 'select * from public.admins')
await as(A, `update public.profiles set phone = '0899999999'`)
await as(ADMIN, `insert into public.products (name, price, sizes) values ('ใหม่', 100, '{S}')`)
await as(ADMIN, `update public.products set price = 120 where name = 'ใหม่'`)
await as(ADMIN, `delete from public.products where name = 'ใหม่'`)
await as(ADMIN, `insert into public.promotions (product_ids, label, min_qty, percent) values (array['${SHIRT}']::uuid[], 'x', 3, 10)`)
await as(ADMIN, `update public.settings set bank_name = 'ธนาคาร'`)

// แอดมินทำได้ และถูกบันทึก
await as(ADMIN, 'select public.log_admin_login()')
await as(ADMIN, `select public.set_order_status('{${orderId}}', 'preorder')`)
const [{ list }] = await as(ADMIN, `select public.admin_list_orders('99900001') as list`)
assert.equal(list.length, 1)
assert.equal(list[0].items.length, 2)
await assert.rejects(as(ADMIN, 'delete from public.audit_log'), /permission denied/)
const actions = (await as(ADMIN, 'select action from public.audit_log where actor = $1', [ADMIN])).map(r => r.action)
for (const a of ['admin_login', 'update orders', 'lookup_student']) assert.ok(actions.includes(a), a)

// โปรหลายรูปแบบ (ใช้บัญชี B)
await as(ADMIN, `insert into public.promotions (id, product_ids, label, min_qty, percent) values ('${MIX}', array['${SHIRT}','${WHITE}']::uuid[], 'ขาว+ดำ', 2, 50)`)
await as(ADMIN, `insert into public.promotions (id, product_ids, label, min_qty, kind) values ('${FREE}', array['${SHIRT}','${WHITE}']::uuid[], '3 แถม 1', 3, 'free')`)
await as(ADMIN, `insert into public.promotions (id, product_ids, label, min_qty, kind, amount) values ('${AMT}', array['${SHIRT}']::uuid[], 'ลด 100', 2, 'amount', 100)`)
await assert.rejects(as(ADMIN, `insert into public.promotions (product_ids, label, min_qty, kind) values ('{}', 'x', 1, 'free')`), /violates check/)
await assert.rejects(as(ADMIN, `insert into public.promotions (product_ids, label, min_qty, kind) values (array['${SHIRT}']::uuid[], 'x', 1, 'amount')`), /violates check/)
const mixed = [{ product_id: SHIRT, size: 'S', qty: 1 }, { product_id: WHITE, size: 'S', qty: 1 }]
const three = [{ product_id: SHIRT, size: 'S', qty: 2 }, { product_id: WHITE, size: 'S', qty: 1 }]
for (const n of [2, 3, 4, 5]) await upload(B, `${B}/m${n}.jpg`, 'm' + n)
await assert.rejects(order(B, mixed, [MIX, FREE], `${B}/m2.jpg`, 0), /one_promo_per_product/)
await assert.rejects(order(B, mixed, [FREE], `${B}/m2.jpg`, 0), /promo_not_met/)
await order(B, mixed, [MIX], `${B}/m2.jpg`, 250)   // 300+200 ลด 50%
await order(B, three, [FREE], `${B}/m3.jpg`, 600)  // 800 ฟรีตัว 200
await order(B, [{ product_id: SHIRT, size: 'S', qty: 2 }], [AMT], `${B}/m4.jpg`, 500)
// สลิปใบเดิมแต่เป็นไฟล์ใหม่ (QR เดิม) ต้องถูกปฏิเสธ; ไม่มี QR (null) ไม่ถูกนับว่าซ้ำ
await upload(A, `${A}/q1.jpg`, 'q1'); await upload(A, `${A}/q2.jpg`, 'q2'); await upload(A, `${A}/q3.jpg`, 'q3')
await order(A, one, [], `${A}/q1.jpg`, 300, '0041000600000101030140225REF1')
await assert.rejects(order(A, one, [], `${A}/q2.jpg`, 300, '0041000600000101030140225REF1'), /slip_used/)
await order(A, one, [], `${A}/q2.jpg`, 300)
await order(A, one, [], `${A}/q3.jpg`, 300)
// ออเดอร์เก่าที่นำเข้า: เจ้าของอีเมลตรงเห็นได้ คนอื่นไม่เห็น และใช้ออเดอร์ใหม่แบบไม่มีสลิป/บัญชีไม่ได้
const LEG = id(20)
await db.exec(`insert into public.orders (id, status, full_name, phone, major, year, student_id, contact, legacy_email, slip_url, total)
  values ('${LEG}', 'preorder', 'เก่า', '0812345678', 'CS', 1, '99900002', 'x', '99900002@go.buu.ac.th', 'https://drive.google.com/open?id=abc', 249);
  insert into public.order_items (order_id, product_id, product_name, size, qty, unit_price) values ('${LEG}', '${SHIRT}', 'เสื้อ', 'M', 1, 249);`)
assert.equal((await as(B, `select * from public.orders where id = '${LEG}'`)).length, 1)
assert.equal((await as(B, `select * from public.order_items where order_id = '${LEG}'`)).length, 1)
assert.equal((await as(A, `select * from public.orders where id = '${LEG}'`)).length, 0)
assert.equal((await as(A, `select * from public.order_items where order_id = '${LEG}'`)).length, 0)
assert.equal((await as(null, `select * from public.orders`).catch(() => [])).length, 0)
await assert.rejects(db.exec(`insert into public.orders (full_name, phone, major, year, student_id, contact) values ('x','0812345678','CS',1,'1','x')`), /violates check/)
await assert.rejects(db.exec(`update public.orders set slip_url = 'https://evil.example/x' where id = '${LEG}'`), /violates check/)
console.log('ผ่านทุกข้อ')
