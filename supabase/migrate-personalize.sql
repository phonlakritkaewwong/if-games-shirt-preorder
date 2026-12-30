-- รันครั้งเดียวใน Supabase SQL editor: ชื่อ/เบอร์บนหลังเสื้อ และไซส์อื่นนอกรายการ (เสื้อ IF Games 2026)
begin;
alter table public.products
  add column personalize boolean not null default false,
  add column free_size boolean not null default false;
alter table public.order_items
  add column print_name text check (print_name is null or char_length(print_name) between 1 and 15),
  add column print_number text check (print_number is null or print_number ~ '^[0-9]{2}$');
drop function public.place_order(jsonb, uuid[], text, int, text);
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
revoke execute on function public.place_order(jsonb, uuid[], text, int, text) from public, anon;
grant execute on function public.place_order(jsonb, uuid[], text, int, text) to authenticated;
commit;
