import { api } from './api.js'
import { html, baht, printText } from './lib.js'

// รายการเสื้อแบบเด่น: ชื่อ + ไซส์ตัวใหญ่ + จำนวน ใช้ทั้งหน้าลูกค้าและแอดมิน (ตรวจ/ส่งมอบง่าย)
export const shirtLines = items => html`<div class="items">${[...new Set(items.map(i => i.product_name))].map(n => html`<p class="nm">${n}</p><ul>${items.filter(i => i.product_name === n).map(i => html`<li><b class="sz">${i.size}</b>${i.print_name && html`<span class="print">${printText(i)}</span>`}<b class="qty">× ${i.qty}</b></li>`)}</ul>`)}</div>`

export const $ = s => document.querySelector(s)
// การ์ดและหัวข้อค่อยๆ ลอยขึ้นตอนเลื่อนมาถึง (ปิดเองเมื่อผู้ใช้ตั้งลดการเคลื่อนไหว)
const still = matchMedia('(prefers-reduced-motion: reduce)')
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
}), { rootMargin: '0px 0px -5% 0px' })
const shown = {}
export const view = markup => {
  $('main').innerHTML = markup
  if (still.matches) return
  $('main').animate([{ opacity: 0, translate: '0 10px' }, { opacity: 1, translate: '0 0' }], 250) // เปลี่ยนหน้าแบบจางเข้า
  // ตัวเลขนับจากค่าเดิมไปค่าใหม่ (ครั้งแรกที่เห็นไม่นับ)
  for (const el of document.querySelectorAll('[data-n]')) {
    const from = shown[el.dataset.k], to = Number(el.dataset.n)
    shown[el.dataset.k] = to
    if (from === undefined || from === to) continue
    const t0 = performance.now()
    const tick = now => {
      const k = Math.min(1, (now - t0) / 400)
      el.textContent = baht(Math.round(from + (to - from) * k))
      if (k < 1) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
  for (const el of document.querySelectorAll('main .card, main section > h2')) { el.classList.add('rv'); io.observe(el) }
}

export function modal(markup) {
  const d = $('#modal')
  d.innerHTML = `<button class="x" data-close aria-label="ปิด">✕</button>${markup}`
  d.onclick = e => { if (e.target === d || e.target.closest('[data-close], a')) d.close() }
  if (!d.open) d.showModal()
}

let timer
export function toast(text) {
  const t = $('#toast')
  t.textContent = text
  t.showPopover?.()
  clearTimeout(timer)
  timer = setTimeout(() => t.hidePopover?.(), 3500)
}

const ERRORS = {
  price_changed: 'ราคาหรือโปรโมชั่นเปลี่ยน กรุณารีโหลดแล้วตรวจยอดอีกครั้ง',
  not_on_sale: 'มีสินค้าที่ปิดรับแล้ว', slip_used: 'สลิปนี้เคยใช้แล้ว',
  too_many_pending: 'มีออเดอร์รอตรวจครบ 5 รายการแล้ว', bad_print: 'ใส่ชื่อบนเสื้อไม่เกิน 15 ตัวอักษร และเบอร์ 2 หลัก (00-99)',
  bad_size: 'ไซส์ไม่ถูกต้อง', not_allowed: 'ใช้ได้เฉพาะบัญชี @go.buu.ac.th',
}

// ครอบ handler: แสดง error และกันกดซ้ำระหว่างกำลังส่ง
export const guard = fn => async e => {
  e?.preventDefault?.()
  const button = e?.submitter ?? e?.currentTarget?.closest?.('button')
  if (button) button.disabled = true
  try { await fn(e) }
  catch (err) {
    console.error(err)
    toast(ERRORS[err.message] ?? 'ทำรายการไม่สำเร็จ ลองใหม่หรือติดต่อแอดมิน')
  }
  finally { if (button) button.disabled = false }
}

export function bindSlips() {
  for (const b of document.querySelectorAll('[data-slip]')) b.onclick = guard(async () => {
    const url = await api.slipUrl(b.dataset.slip)
    modal(html`<h2>สลิป</h2>${url ? html`<img class="slip" src="${url}" alt="สลิปโอนเงิน">` : html`<p>โหมดตัวอย่าง: รูปหายเมื่อรีโหลดหน้า</p>`}
      <button class="btn" data-close>ปิด <span>✕</span></button>`)
  })
}
