-- ย้ายโปรโมชั่นเดิมไปแบบกลุ่มสินค้า + หลายรูปแบบ (รันครั้งเดียวกับฐานข้อมูลที่ใช้งานอยู่)
begin;
alter table public.promotions add column product_ids uuid[];
update public.promotions set product_ids = array[product_id];
alter table public.promotions
  alter column product_ids set not null,
  add check (cardinality(product_ids) >= 1),
  drop column product_id,
  add column kind text not null default 'percent' check (kind in ('percent', 'amount', 'free')),
  add column amount int not null default 0,
  alter column percent set default 0,
  drop constraint promotions_percent_check,
  add check ((kind = 'percent' and percent between 1 and 100) or (kind = 'amount' and amount >= 1) or kind = 'free');
create or replace function public.place_order(p_items jsonb, p_promo_ids uuid[], p_slip_path text, p_expected_total int)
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
  if exists (select 1 from public.orders where slip_hash = v_hash or slip_path = p_slip_path) then
    raise exception 'slip_used';
  end if;

  insert into public.orders (user_id, full_name, phone, major, year, student_id, contact, slip_path, slip_hash)
  values (v_uid, v_profile.full_name, v_profile.phone, v_profile.major, v_profile.year,
          v_profile.student_id, v_profile.contact, p_slip_path, v_hash)
  returning id into v_order;

  for v_item in select * from jsonb_to_recordset(p_items) as x(product_id uuid, size text, qty int) loop
    select * into v_product from public.products
      where id = v_item.product_id and active and now() >= sale_start and (sale_end is null or now() < sale_end);
    if not found then raise exception 'not_on_sale'; end if;
    if v_item.qty is null or v_item.qty not between 1 and 20 then raise exception 'bad_qty'; end if;
    if v_item.size is null or not (v_item.size = any (v_product.sizes)) then raise exception 'bad_size'; end if;
    insert into public.order_items (order_id, product_id, product_name, size, qty, unit_price)
    values (v_order, v_product.id, v_product.name, v_item.size, v_item.qty, v_product.price);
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
commit;
