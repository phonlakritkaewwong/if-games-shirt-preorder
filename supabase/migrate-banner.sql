-- รันครั้งเดียวใน Supabase SQL editor: แบนเนอร์หน้าแรก (รูปที่ทำเอง) แก้ได้จากแอดมิน > แบนเนอร์
begin;
create table public.banner (
  id boolean primary key default true check (id),  -- มีแถวเดียว
  active boolean not null default false,
  image_desktop_path text,                         -- รูปแบนเนอร์จอคอม
  image_mobile_path text,                          -- รูปแบนเนอร์มือถือ (ว่าง = ใช้รูปจอคอม)
  image_alt text not null default '' check (char_length(image_alt) <= 120),  -- คำอธิบายรูปสำหรับคนที่มองไม่เห็นรูป
  link text not null default '' check (link = '' or link like '#/%' or link like 'https://%'),  -- กดแบนเนอร์แล้วไปที่นี่
  -- กล่องดำ "มารับเสื้อ" ใต้หัวเว็บ (ค่าเริ่มต้น = ของเดิม)
  hero_active boolean not null default true,
  hero_label text not null default 'รับเสื้อ' check (char_length(hero_label) <= 40),
  hero_title text not null default 'มารับเสื้อ' check (char_length(hero_title) <= 60),
  hero_text text not null default 'ตรวจสอบสถานะและวันเวลารับเสื้อของคุณ' check (char_length(hero_text) <= 200),
  hero_button text not null default 'ดูออเดอร์ของฉัน' check (char_length(hero_button) <= 40),
  hero_link text not null default '#/orders' check (hero_link = '' or hero_link like '#/%' or hero_link like 'https://%'),
  hero_big text not null default 'IF' check (char_length(hero_big) <= 6),  -- ตัวอักษรใหญ่จางๆ หลังรูป
  hero_front_path text default '/shirts/cut-front.webp',  -- รูปหน้า (ใหญ่)
  hero_back_path text default '/shirts/cut-back.webp'     -- รูปหลัง (เล็ก)
);
insert into public.banner default values;
create trigger log_banner after update on public.banner for each row execute function public.log_change();
alter table public.banner enable row level security;
create policy public_read on public.banner for select using (true);
create policy admin_update on public.banner for update using (public.is_admin()) with check (public.is_admin());
revoke all on public.banner from public, anon, authenticated;
grant select on public.banner to anon, authenticated;
grant update on public.banner to authenticated;
commit;
