-- รันครั้งเดียวใน Supabase SQL editor: แบนเนอร์หน้าแรกที่แก้ได้จากแอดมิน
begin;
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
commit;
