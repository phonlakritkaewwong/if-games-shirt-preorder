// ข้อมูลจำลองในเบราว์เซอร์ ไว้ดูหน้าเว็บก่อนต่อ Supabase (ไม่มีความปลอดภัยใดๆ ใช้เฉพาะ dev)
import { price } from './lib.js'

const shirt = (color, back) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#eceef0"/>
  <path fill="${color}" d="M140 70l-85 45 28 70 37-14v160h160V171l37 14 28-70-85-45q-60 40-120 0z"/>
  <text x="200" y="${back ? 230 : 190}" fill="#fff" font-family="sans-serif" font-weight="800" font-size="${back ? 64 : 28}" text-anchor="middle">${back ? '68' : 'SE BUU'}</text></svg>`)

const art = (text, size) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><text x="200" y="140" fill="#fff" font-family="sans-serif" font-weight="800" font-size="${size}" text-anchor="middle">${text}</text></svg>`)

const day = 86400000
const product = (id, section, name, p, color, days) => ({
  id, section, name, price: p, sizes: ['S', 'M', 'L', 'XL', '2XL'], image_paths: [shirt(color), shirt(color, true)],
  shirt_color: color, art_front_path: art('SE BUU', 90), art_back_path: art('68', 180), art_sleeve_path: art('SE', 160),
  size_chart_path: null, description: 'เสื้อตัวอย่างสำหรับดูหน้าเว็บ', details: 'ผ้าไมโคร ซักเครื่องได้',
  sale_start: new Date(Date.now() - day).toISOString(), sale_end: new Date(Date.now() + days * day).toISOString(), active: true,
})
const seed = {
  user: null, profile: null, orders: [], logs: [],
  settings: { bank_name: 'ธนาคารตัวอย่าง', account_name: 'บัญชีตัวอย่าง', account_no: '000-0-00000-0', contact_url: 'https://line.me/', pickup_info: '' },
  products: [
    product('a', 'เสื้อรุ่น', 'เสื้อรุ่น SE สีดำ', 350, '#17141f', 14),
    product('b', 'เสื้อรุ่น', 'เสื้อโปโล SE สีม่วง', 390, '#7b5cff', 14),
    product('c', 'เสื้อกีฬา', 'เสื้อกีฬาสีแดง', 250, '#d9232d', 7),
    product('d', 'เสื้อกีฬา', 'เสื้อกีฬาสีน้ำเงิน', 250, '#1f5fd9', 7),
  ],
  promos: [{ id: 'p1', product_ids: ['a'], label: '2 ตัว ลด 50%', min_qty: 2, percent: 50, active: true }],
  banner: { active: true, badge: 'ขายดีอันดับ 1 ปีที่แล้ว', eyebrow: 'PRE-ORDER 4 – 20 ม.ค.', title: 'IF GAMES 2026',
    subtitle: 'เสื้อกีฬาคณะ 4 สี ใส่ชื่อและเบอร์ของคุณเองบนหลังเสื้อ', price_text: 'เริ่ม 249.-', button_text: 'สั่งจองเลย', button_link: '#/p/a',
    image_paths: ['/banner/white-black.webp', '/banner/black-white.webp', '/banner/white-red.webp', '/banner/white-pink.webp'],
    bg_from: '#07070c', bg_to: '#5a0b16', title_color: '#ffffff', text_color: '#f1f1f6', accent_color: '#ffc21a', accent_text_color: '#14110a' },
}

const KEY = 'demo-db'
const db = JSON.parse(localStorage.getItem(KEY)) ?? seed
const save = () => localStorage.setItem(KEY, JSON.stringify(db))
const log = action => { db.logs.unshift({ id: db.logs.length + 1, at: new Date().toISOString(), actor_email: db.user?.email, action }); save() }
const upsert = (list, row) => {
  const old = list.find(x => x.id === row.id)
  if (old) Object.assign(old, row)
  else list.push({ ...row, id: crypto.randomUUID() })
}
const files = new Map()

export default {
  session: async () => db.user,
  login: async () => { db.user = { id: 'u', email: '99900000@go.buu.ac.th', isAdmin: true }; save() },
  logout: async () => { db.user = null; save() },
  catalog: async () => ({
    products: db.products.map(p => ({ ...p, images: p.image_paths, size_chart: p.size_chart_path,
      art: { color: p.shirt_color, front: p.art_front_path, back: p.art_back_path, sleeve: p.art_sleeve_path } })),
    promos: db.promos, settings: db.settings,
    banner: db.banner && { ...db.banner, images: db.banner.image_paths },
  }),
  getProfile: async () => db.profile,
  saveProfile: async p => { db.profile = { ...p, student_id: db.user.email.split('@')[0] }; save() },
  async placeOrder(items, promoIds, file) {
    const t = price(items, db.products, db.promos, promoIds)
    const slip_path = crypto.randomUUID()
    files.set(slip_path, URL.createObjectURL(file))
    db.orders.unshift({
      ...db.profile, id: crypto.randomUUID(), order_no: db.orders.length + 1, status: 'pending_review',
      total: t.total, discount: t.discount, slip_path, created_at: new Date().toISOString(),
      items: t.lines.map(l => ({ product_id: l.product_id, product_name: l.product.name, size: l.size, qty: l.qty, unit_price: l.product.price,
        print_name: l.print_name ?? null, print_number: l.print_number ?? null })),
    })
    save()
  },
  myOrders: async () => db.orders,
  slipUrl: async path => files.get(path),
  logAdminLogin: async () => log('admin_login'),
  adminOrders: async (studentId, isExport) => {
    log(isExport ? 'export_orders' : studentId ? 'lookup_student' : 'list_orders')
    return db.orders.filter(o => !studentId || o.student_id === studentId)
  },
  setStatus: async (ids, status) => { for (const o of db.orders) if (ids.includes(o.id)) o.status = status; log('update orders') },
  uploadImage: file => new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(file) }),
  saveProduct: async p => { upsert(db.products, p); log('save products') },
  savePromo: async p => { upsert(db.promos, p); log('save promotions') },
  saveSettings: async s => { Object.assign(db.settings, s); log('update settings') },
  saveBanner: async b => { db.banner = { ...(db.banner ?? seed.banner), ...b }; log('update banner') },
  logs: async () => db.logs,
}
