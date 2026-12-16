-- รันครั้งเดียว: รองรับออเดอร์เก่าที่นำเข้า (ไม่มีบัญชี/ไฟล์สลิป)
begin;
alter table public.orders alter column user_id drop not null;
alter table public.orders alter column slip_path drop not null;
alter table public.orders alter column slip_hash drop not null;
alter table public.orders add column legacy_email text;
alter table public.orders add column slip_url text check (slip_url is null or slip_url like 'https://drive.google.com/%');
alter table public.orders add column note text;
alter table public.orders add constraint orders_legacy_or_full
  check (legacy_email is not null or (user_id is not null and slip_path is not null and slip_hash is not null));

create function public.my_legacy(e text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(e is not null and lower(auth.jwt()->>'email') = e and auth.jwt()->'app_metadata'->>'provider' = 'google', false)
$$;
grant execute on function public.my_legacy(text) to anon, authenticated;

drop policy own_read on public.orders;
create policy own_read on public.orders for select using (user_id = auth.uid() or public.my_legacy(legacy_email));
drop policy own_read on public.order_items;
create policy own_read on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.my_legacy(o.legacy_email))));
commit;
