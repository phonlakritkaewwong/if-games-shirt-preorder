# KLUNGSHIRT IF — เว็บพรีออเดอร์เสื้อ

## ดูหน้าเว็บ (โหมดตัวอย่าง ไม่ต้องสมัครอะไร)

```powershell
npm install
```

```powershell
npm run dev
```

เปิด http://localhost:5173 แล้วกด "เข้าสู่ระบบ" จะได้ผู้ใช้จำลองที่เป็นแอดมินด้วย

## ต่อของจริง (Supabase)

1. สร้างโปรเจกต์ที่ supabase.com แล้วรัน `supabase/schema.sql` ทั้งไฟล์ใน SQL Editor
2. Authentication > Sign In / Providers: เปิด **Google** (ต้องสร้าง OAuth Client ใน Google Cloud Console) และ **ปิด Email**
3. Authentication > URL Configuration: ใส่ที่อยู่เว็บจริงใน Site URL และ Redirect URLs
4. คัดลอก `.env.example` เป็น `.env` แล้วใส่ Project URL กับ anon/publishable key (**ห้ามใส่ service_role**)
5. ล็อกอินเว็บหนึ่งครั้ง แล้วตั้งตัวเองเป็นแอดมินใน SQL Editor:
   ```sql
   insert into public.admins select id from auth.users where email = 'รหัสนิสิต@go.buu.ac.th';
   ```
6. เข้าเมนูแอดมิน > ตั้งค่า ใส่บัญชีธนาคารและลิงก์ติดต่อ แล้วเพิ่มสินค้า

## เช็กหลังต่อ Supabase (ก่อนเปิดให้คนอื่นใช้)

โค้ดส่วนที่คุยกับ Supabase จริงยังไม่เคยรัน ที่ทดสอบแล้วคือกฎใน schema บน Postgres จำลองกับหน้าเว็บในโหมดตัวอย่าง

- [ ] ล็อกอิน สั่งซื้อ แนบสลิป และเห็นออเดอร์ได้ครบหนึ่งรอบ
- [ ] บัญชี Google ที่ไม่ใช่ @go.buu.ac.th สั่งซื้อไม่ได้
- [ ] แนบไฟล์สลิปเดิมซ้ำแล้วถูกปฏิเสธ
- [ ] นิสิตคนที่สองมองไม่เห็นออเดอร์และสลิปของคนแรก
- [ ] บัญชีที่ไม่ใช่แอดมินเข้า `#/admin` ไม่ได้
- [ ] แอดมินเปลี่ยนสถานะแล้วลูกค้าเห็น และมีบันทึกในแท็บ Log

## ขึ้นเว็บ

```powershell
npm run build
```

เอาโฟลเดอร์ `dist` ไปวางบน static host ได้เลย บน Netlify หรือ Cloudflare Pages ไฟล์ `_headers`
จะตั้ง header ความปลอดภัยให้เอง ถ้าใช้ host อื่นต้องตั้ง `X-Frame-Options: DENY` กับ `Strict-Transport-Security` เอง

## เสื้อ 3D

ในฟอร์มสินค้าให้ติ๊ก "เปิดให้ดูแบบ 3D" เลือกสีเสื้อ แล้วอัปลายหน้า หลัง และแขน เป็น PNG พื้นใส
ตอนนี้มีทรงเดียวคือเสื้อยืดคอกลม และแสดงลายแขนข้างเดียว

ถ้าเคยรัน `schema.sql` รุ่นก่อนไปแล้ว ให้รันเพิ่ม:

```sql
alter table public.products
  add column shirt_color text check (shirt_color ~ '^#[0-9a-fA-F]{6}$'),
  add column art_front_path text, add column art_back_path text, add column art_sleeve_path text;
```

## ทดสอบ

```powershell
npm test
```

## สิ่งที่ระบบไม่ได้ทำ

- ไม่ตรวจเงินเข้าอัตโนมัติ: แอดมินต้องเช็กยอดในแอปธนาคารก่อนเปลี่ยนสถานะเป็น Preorder
- ไม่แจ้งเตือนทางอีเมล/LINE: ลูกค้าดูสถานะที่หน้า "ออเดอร์ของฉัน"
- สลิปไม่ผ่านแล้ว ลูกค้าส่งใหม่เองไม่ได้ ต้องติดต่อแอดมิน
- ไม่จำกัดจำนวนครั้งการอัปโหลดไฟล์สลิป (จำกัดแค่ชนิด ขนาด 5 MB และออเดอร์รอตรวจ 5 รายการ)
- Log การเปิดดูออเดอร์บันทึกที่ RPC; คนที่มีสิทธิ์เจ้าของโปรเจกต์ Supabase แก้ log ได้ จึงควรจำกัดคนที่เข้า Dashboard และเปิด 2FA

> ใส่ URL และ publishable key ของ Supabase ใน `.env` (ดู `.env.example`) และแทน `admin@example.com` ด้วยอีเมลแอดมินของคุณ
