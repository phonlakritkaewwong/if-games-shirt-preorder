class Safe {
  constructor(s) { this.s = s }
  toString() { return this.s }
}
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const part = v => Array.isArray(v) ? v.map(part).join('') : v instanceof Safe ? v.s : v === false ? '' : esc(v)

// ทุกค่าที่แทรกใน html`` ถูก escape เสมอ (กัน XSS จากชื่อ/ช่องติดต่อที่ลูกค้ากรอก)
export const html = (strings, ...values) =>
  new Safe(strings.reduce((out, s, i) => out + part(values[i - 1]) + s))

export const baht = n => '฿' + Number(n).toLocaleString('en-US')
export const date = d => new Date(d).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })

export const STATUS = {
  pending_review: 'รอตรวจสลิป', rejected: 'สลิปไม่ผ่าน', preorder: 'Preorder', producing: 'กำลังสั่งทำ',
  shipping: 'กำลังจัดส่ง', ready: 'มารับได้แล้ว', completed: 'เสร็จสิ้น', cancelled: 'ยกเลิก',
}
export const STEPS = ['pending_review', 'preorder', 'producing', 'shipping', 'ready', 'completed']
export const PAID = ['preorder', 'producing', 'shipping', 'ready', 'completed']

export const saleState = (p, now = Date.now()) =>
  now < Date.parse(p.sale_start) ? 'soon' : p.sale_end && now >= Date.parse(p.sale_end) ? 'closed' : 'open'

// ต้องคำนวณตรงกับ place_order ใน schema.sql (เซิร์ฟเวอร์เป็นคนตัดสิน)
export function price(cart, products, promos, selected) {
  const lines = cart.map(l => ({ ...l, product: products.find(p => p.id === l.product_id) })).filter(l => l.product)
  const subtotal = lines.reduce((s, l) => s + l.qty * l.product.price, 0)
  let discount = 0
  const applied = []
  const used = new Set() // สินค้าหนึ่งตัวใช้ได้แค่หนึ่งคูปอง
  for (const promo of promos) {
    if (!selected.includes(promo.id) || promo.product_ids.some(id => used.has(id))) continue
    const own = lines.filter(l => promo.product_ids.includes(l.product_id))
    const qty = own.reduce((s, l) => s + l.qty, 0)
    if (qty < promo.min_qty) continue
    const amount = own.reduce((s, l) => s + l.qty * l.product.price, 0)
    discount += promo.kind === 'amount' ? Math.min(promo.amount, amount)
      : promo.kind === 'free'
        ? own.flatMap(l => Array(l.qty).fill(l.product.price)).sort((a, b) => a - b).slice(0, Math.floor(qty / promo.min_qty)).reduce((s, x) => s + x, 0)
        : Math.round(amount * promo.percent / 100)
    promo.product_ids.forEach(id => used.add(id))
    applied.push(promo)
  }
  return { lines, subtotal, discount, total: subtotal - discount, applied }
}

// ชื่อ/เบอร์บนหลังเสื้อ (สินค้าที่เปิด personalize)
export const printText = i => i.print_name ? `${i.print_name} #${i.print_number}` : ''

export const promoRule = p => `ซื้อครบ ${p.min_qty} ตัว ` +
  (p.kind === 'amount' ? `ลด ${baht(p.amount)}` : p.kind === 'free' ? 'ฟรีตัวที่ถูกที่สุด (ทุกครบชุด)' : `ลด ${p.percent}%`)

// ช่องที่ขึ้นต้นด้วย = + - @ ถูกเติม ' กัน Excel รันเป็นสูตร; BOM ให้ Excel อ่านภาษาไทยถูก
export const toCsv = rows => '﻿' + rows.map(row => row.map(v => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return `"${s.replace(/"/g, '""')}"`
}).join(',')).join('\r\n')
