-- รันไฟล์นี้ครั้งเดียวใน Supabase Dashboard > SQL Editor

create table public.admins (
  user_id uuid primary key references auth.users on delete cascade
);

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 100),
  phone text not null check (phone ~ '^[0-9]{9,10}$'),
  major text not null check (char_length(major) between 1 and 100),
  year int not null check (year between 1 and 8),
  student_id text not null,
  contact text not null check (char_length(contact) between 1 and 200)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  section text not null default 'เสื้อ',           -- หมวด/ช่วงบนหน้าหลัก
  name text not null check (char_length(name) between 1 and 120),
  price int not null check (price > 0),            -- บาท
  sizes text[] not null check (cardinality(sizes) > 0),
  image_paths text[] not null default '{}',
  size_chart_path text,
  shirt_color text check (shirt_color ~ '^#[0-9a-fA-F]{6}$'), -- มีค่า = เปิดดูแบบ 3D
  art_front_path text,                             -- ลายแปะบนเสื้อ 3D (PNG พื้นใส)
  art_back_path text,
  art_sleeve_path text,
  personalize boolean not null default false,      -- ให้ลูกค้าใส่ชื่อ (แทนคำว่า NAME) และเบอร์ 00-99 บนหลังเสื้อ
  free_size boolean not null default false,        -- ให้ลูกค้าพิมพ์ไซส์อื่นนอกรายการได้ (พรีออเดอร์ สั่งตัดไซส์ได้)
  description text,
  details text,
  sale_start timestamptz not null default now(),
  sale_end timestamptz,
  active boolean not null default true,
  check (sale_end is null or sale_end > sale_start)
);

-- "ซื้อสินค้าในกลุ่ม product_ids (สี/ไซส์คละได้) รวมครบ min_qty ตัว แล้วได้ส่วนลดตาม kind"
--   percent = ลด % ของทุกตัวในกลุ่ม | amount = ลดเป็นบาทครั้งเดียว | free = ฟรีตัวที่ถูกที่สุด 1 ตัวต่อทุก min_qty ตัว
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  product_ids uuid[] not null check (cardinality(product_ids) >= 1),
  label text not null,
  min_qty int not null check (min_qty >= 1),
  kind text not null default 'percent' check (kind in ('percent', 'amount', 'free')),
  percent int not null default 0,
  amount int not null default 0,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  active boolean not null default true,
  check ((kind = 'percent' and percent between 1 and 100) or (kind = 'amount' and amount >= 1) or kind = 'free')
);

create table public.settings (
  id boolean primary key default true check (id),  -- มีแถวเดียว
  bank_name text not null default '',
  account_name text not null default '',
  account_no text not null default '',
  contact_url text not null default '' check (contact_url = '' or contact_url like 'https://%'),
  pickup_info text not null default '' check (char_length(pickup_info) <= 500)  -- ประกาศวัน เวลา สถานที่รับเสื้อ
);
insert into public.settings default values;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity,
  user_id uuid references auth.users,              -- null = ออเดอร์เก่าที่นำเข้า (ผูกกับบัญชีผ่าน legacy_email)
  status text not null default 'pending_review' check (status in
    ('pending_review','rejected','preorder','producing','shipping','ready','completed','cancelled')),
  discount int not null default 0,
  total int not null default 0,
  full_name text not null,
  phone text not null,
  major text not null,
  year int not null,
  student_id text not null,
  contact text not null,
  slip_path text unique,
  slip_hash text unique,                  -- กันใช้สลิปไฟล์เดิมซ้ำ
  slip_ref text unique,                            -- ข้อมูลใน QR บนสลิป กันสลิปใบเดิมที่ถ่าย/แคปใหม่ (null = อ่าน QR ไม่ได้)
  legacy_email text,                               -- ออเดอร์เก่า: อีเมลเจ้าของ (ตัวพิมพ์เล็ก)
  slip_url text check (slip_url is null or slip_url like 'https://drive.google.com/%'), -- ออเดอร์เก่า: ลิงก์สลิปเดิม
  note text,
  created_at timestamptz not null default now(),
  check (legacy_email is not null or (user_id is not null and slip_path is not null and slip_hash is not null))
);
create index on public.orders (user_id);
create index on public.orders (student_id);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid not null references public.products, -- สินค้าที่มีคนสั่งแล้วลบไม่ได้ ให้ปิด active แทน
  product_name text not null,
  size text not null,
  qty int not null,
  unit_price int not null,
  print_name text check (print_name is null or char_length(print_name) between 1 and 15),  -- ชื่อบนหลังเสื้อ
  print_number text check (print_number is null or print_number ~ '^[0-9]{2}$')        -- เบอร์ 00-99
);
create index on public.order_items (order_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_email text,
  action text not null,
  detail jsonb
);

-- ---------- helpers ----------

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create function public.is_buu() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(lower(auth.jwt()->>'email') like '%@go.buu.ac.th'
    and auth.jwt()->'app_metadata'->>'provider' = 'google', false)
$$;

-- เจ้าของออเดอร์เก่า: ล็อกอินด้วย Google และอีเมลตรงกับที่นำเข้า (ตรวจ provider กันคนสมัครด้วยอีเมลคนอื่น)
create function public.my_legacy(e text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(e is not null and lower(auth.jwt()->>'email') = e and auth.jwt()->'app_metadata'->>'provider' = 'google', false)
$$;

create function public.write_log(p_action text, p_detail jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, actor_email, action, detail)
  values (auth.uid(), auth.jwt()->>'email', p_action, p_detail)
$$;

create function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.write_log(lower(tg_op) || ' ' || tg_table_name,
    jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)));
  return null;
end $$;

create trigger log_products after insert or update or delete on public.products for each row execute function public.log_change();
create trigger log_promotions after insert or update or delete on public.promotions for each row execute function public.log_change();
create trigger log_settings after update on public.settings for each row execute function public.log_change();
create trigger log_admins after insert or delete on public.admins for each row execute function public.log_change();
create trigger log_order_status after update of status on public.orders for each row execute function public.log_change();

-- รหัสนิสิตมาจากอีเมลที่ล็อกอิน ผู้ใช้แก้เองไม่ได้ (กันสวมรอยตอนรับเสื้อ)
create function public.set_profile_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.user_id := auth.uid();
  new.student_id := split_part(auth.jwt()->>'email', '@', 1);
  return new;
end $$;
create trigger profile_identity before insert or update on public.profiles for each row execute function public.set_profile_identity();

-- ---------- RLS ----------

alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.promotions enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.audit_log enable row level security;

create policy self_read on public.admins for select using (user_id = auth.uid());

create policy own_read on public.profiles for select using (user_id = auth.uid());
create policy own_insert on public.profiles for insert with check (user_id = auth.uid() and public.is_buu());
create policy own_update on public.profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_buu());

create policy public_read on public.products for select using (active or public.is_admin());
create policy admin_write on public.products for all using (public.is_admin()) with check (public.is_admin());
create policy public_read on public.promotions for select using (active or public.is_admin());
create policy admin_write on public.promotions for all using (public.is_admin()) with check (public.is_admin());
create policy public_read on public.settings for select using (true);
create policy admin_update on public.settings for update using (public.is_admin()) with check (public.is_admin());

-- ลูกค้าอ่านได้เฉพาะของตัวเอง; แอดมินอ่านผ่าน admin_list_orders เท่านั้น (เพื่อให้ถูกบันทึก log)
create policy own_read on public.orders for select using (user_id = auth.uid() or public.my_legacy(legacy_email));
create policy own_read on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.my_legacy(o.legacy_email))));

create policy admin_read on public.audit_log for select using (public.is_admin());

-- ให้สิทธิ์เท่าที่ใช้ ไม่พึ่งค่าเริ่มต้นของโปรเจกต์ (โปรเจกต์ใหม่ไม่เปิดตารางให้ API อัตโนมัติแล้ว)
revoke all on public.admins, public.profiles, public.products, public.promotions, public.settings,
  public.orders, public.order_items, public.audit_log from anon, authenticated;
grant select on public.products, public.promotions, public.settings to anon, authenticated;
grant select on public.admins, public.profiles, public.orders, public.order_items, public.audit_log to authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.products, public.promotions to authenticated;
grant update on public.settings to authenticated;

-- ---------- RPC ----------

-- ราคา ส่วนลด และช่วงเวลาขาย คำนวณที่เซิร์ฟเวอร์ทั้งหมด
create function public.place_order(p_items jsonb, p_promo_ids uuid[], p_slip_path text, p_expected_total int, p_slip_ref text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_product public.products;
  v_promo public.promotions;
  v_item record;
  v_order uuid;
  v_hash text;
  v_total int;
  v_discount int := 0;
  v_qty int;
  v_amount int;
  v_used uuid[] := '{}';
  v_n int := 0;
  v_size text;
  v_name text;
begin
  if v_uid is null or not public.is_buu() then raise exception 'not_allowed'; end if;
  select * into v_profile from public.profiles where user_id = v_uid;
  if not found then raise exception 'profile_required'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'bad_items';
  end if;
  perform pg_advisory_xact_lock(hashtext(v_uid::text));
  if (select count(*) from public.orders where user_id = v_uid and status = 'pending_review') >= 5 then
    raise exception 'too_many_pending';
  end if;

  select coalesce(metadata->>'eTag', name) into v_hash from storage.objects
    where bucket_id = 'slips' and name = p_slip_path and split_part(name, '/', 1) = v_uid::text;
  if not found then raise exception 'slip_missing'; end if;
  p_slip_ref := nullif(left(btrim(p_slip_ref), 500), '');
  if exists (select 1 from public.orders where slip_hash = v_hash or slip_path = p_slip_path or slip_ref = p_slip_ref) then
    raise exception 'slip_used';
  end if;

  insert into public.orders (user_id, full_name, phone, major, year, student_id, contact, slip_path, slip_hash, slip_ref)
  values (v_uid, v_profile.full_name, v_profile.phone, v_profile.major, v_profile.year,
          v_profile.student_id, v_profile.contact, p_slip_path, v_hash, p_slip_ref)
  returning id into v_order;

  for v_item in select * from jsonb_to_recordset(p_items) as x(product_id uuid, size text, qty int, print_name text, print_number text) loop
    select * into v_product from public.products
      where id = v_item.product_id and active and now() >= sale_start and (sale_end is null or now() < sale_end);
    if not found then raise exception 'not_on_sale'; end if;
    if v_item.qty is null or v_item.qty not between 1 and 20 then raise exception 'bad_qty'; end if;
    v_size := nullif(btrim(v_item.size), '');
    if v_size is null or not (v_size = any (v_product.sizes) or (v_product.free_size and char_length(v_size) <= 30)) then
      raise exception 'bad_size';
    end if;
    v_name := nullif(btrim(v_item.print_name), '');
    if v_product.personalize then
      if v_name is null or char_length(v_name) > 15 or v_item.print_number is null or v_item.print_number !~ '^[0-9]{2}$' then
        raise exception 'bad_print';
      end if;
    elsif v_name is not null or v_item.print_number is not null then
      raise exception 'bad_print';
    end if;
    insert into public.order_items (order_id, product_id, product_name, size, qty, unit_price, print_name, print_number)
    values (v_order, v_product.id, v_product.name, v_size, v_item.qty, v_product.price, v_name, v_item.print_number);
  end loop;

  for v_promo in select * from public.promotions
    where id = any (p_promo_ids) and active and now() >= starts_at and (ends_at is null or now() < ends_at) loop
    if v_promo.product_ids && v_used then raise exception 'one_promo_per_product'; end if;
    v_used := v_used || v_promo.product_ids;
    v_n := v_n + 1;
    select coalesce(sum(qty), 0), coalesce(sum(qty * unit_price), 0) into v_qty, v_amount
      from public.order_items where order_id = v_order and product_id = any (v_promo.product_ids);
    if v_qty < v_promo.min_qty then raise exception 'promo_not_met'; end if;
    v_discount := v_discount + case v_promo.kind
      when 'percent' then round(v_amount * v_promo.percent / 100.0)
      when 'amount' then least(v_promo.amount, v_amount)
      else (select coalesce(sum(s.p), 0) from (
        select oi.unit_price as p from public.order_items oi, generate_series(1, oi.qty)
        where oi.order_id = v_order and oi.product_id = any (v_promo.product_ids)
        order by 1 limit v_qty / v_promo.min_qty) s)
    end;
  end loop;
  if v_n <> coalesce(cardinality(p_promo_ids), 0) then raise exception 'promo_invalid'; end if;

  select sum(qty * unit_price) - v_discount into v_total from public.order_items where order_id = v_order;
  if v_total is distinct from p_expected_total then raise exception 'price_changed'; end if;
  update public.orders set total = v_total, discount = v_discount where id = v_order;
  return v_order;
end $$;

create function public.set_order_status(p_ids uuid[], p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.orders set status = p_status where id = any (p_ids);
end $$;

-- ใช้ทั้งหน้ารายการ/สรุปยอด, ค้นด้วยรหัสนิสิตตอนรับเสื้อ และส่งออก Excel
create function public.admin_list_orders(p_student_id text default null, p_export boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  perform public.write_log(
    case when p_export then 'export_orders' when p_student_id is not null then 'lookup_student' else 'list_orders' end,
    jsonb_build_object('student_id', p_student_id));
  return (select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object('items',
            (select jsonb_agg(to_jsonb(i) order by i.id) from public.order_items i where i.order_id = o.id))
          order by o.created_at desc), '[]')
          from public.orders o where p_student_id is null or o.student_id = p_student_id);
end $$;

create function public.log_admin_login() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then perform public.write_log('admin_login', null); end if;
end $$;

revoke execute on function public.write_log(text, jsonb) from public, anon, authenticated;
revoke execute on function public.place_order(jsonb, uuid[], text, int, text) from public, anon;
revoke execute on function public.set_order_status(uuid[], text) from public, anon;
revoke execute on function public.admin_list_orders(text, boolean) from public, anon;
revoke execute on function public.log_admin_login() from public, anon;
grant execute on function public.is_admin(), public.is_buu(), public.my_legacy(text) to anon, authenticated;
grant execute on function public.place_order(jsonb, uuid[], text, int, text), public.set_order_status(uuid[], text),
  public.admin_list_orders(text, boolean), public.log_admin_login() to authenticated;

-- ---------- ที่เก็บไฟล์ ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('slips', 'slips', false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('products', 'products', true, 5242880, array['image/jpeg','image/png','image/webp']);

-- สลิป: อัปโหลดเข้าโฟลเดอร์ตัวเอง, ห้ามแก้/ลบ, เจ้าของกับแอดมินเท่านั้นที่ดูได้
create policy slip_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'slips' and split_part(name, '/', 1) = auth.uid()::text and public.is_buu());
create policy slip_read on storage.objects for select to authenticated using (
  bucket_id = 'slips' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
create policy product_files on storage.objects for all to authenticated
  using (bucket_id = 'products' and public.is_admin())
  with check (bucket_id = 'products' and public.is_admin());

-- ---------- แบนเนอร์หน้าแรก ----------

create table public.banner (
  id boolean primary key default true check (id),  -- มีแถวเดียว
  active boolean not null default false,
  badge text not null default '' check (char_length(badge) <= 60),
  eyebrow text not null default '' check (char_length(eyebrow) <= 80),
  title text not null default '' check (char_length(title) <= 60),
  subtitle text not null default '' check (char_length(subtitle) <= 200),
  price_text text not null default '' check (char_length(price_text) <= 40),
  button_text text not null default '' check (char_length(button_text) <= 40),
  button_link text not null default '' check (button_link = '' or button_link like '#/%' or button_link like 'https://%'),
  image_paths text[] not null default '{}' check (cardinality(image_paths) <= 6),
  bg_from text not null default '#07070c' check (bg_from ~ '^#[0-9a-fA-F]{6}$'),
  bg_to text not null default '#5a0b16' check (bg_to ~ '^#[0-9a-fA-F]{6}$'),
  title_color text not null default '#ffffff' check (title_color ~ '^#[0-9a-fA-F]{6}$'),
  text_color text not null default '#f1f1f6' check (text_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text not null default '#ffc21a' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_text_color text not null default '#14110a' check (accent_text_color ~ '^#[0-9a-fA-F]{6}$')
);
-- แบนเนอร์เสื้อ IF Games 2026 (แก้ได้ที่แอดมิน > แบนเนอร์)
insert into public.banner (active, badge, eyebrow, title, subtitle, price_text, button_text, button_link, image_paths)
values (true, 'ขายดีอันดับ 1 ปีที่แล้ว', 'PRE-ORDER 4 – 20 ม.ค.', 'IF GAMES 2026',
  'เสื้อกีฬาคณะ 4 สี ใส่ชื่อและเบอร์ของคุณเองบนหลังเสื้อ', 'เริ่ม 249.-', 'สั่งจองเลย', '#/p/f6ab7f02-cba4-46f2-a782-4a7da87fb8e8',
  '{/banner/white-black.webp,/banner/black-white.webp,/banner/white-red.webp,/banner/white-pink.webp}');
create trigger log_banner after update on public.banner for each row execute function public.log_change();
alter table public.banner enable row level security;
create policy public_read on public.banner for select using (true);
create policy admin_update on public.banner for update using (public.is_admin()) with check (public.is_admin());
revoke all on public.banner from public, anon, authenticated;
grant select on public.banner to anon, authenticated;
grant update on public.banner to authenticated;
