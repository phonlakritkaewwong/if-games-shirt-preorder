import { html } from './lib.js'

// แบนเนอร์ใหญ่หน้าแรก แก้ข้อความ รูป และสีได้ที่แอดมิน > แบนเนอร์ (ตาราง banner มีแถวเดียว)
export const BANNER_TEXT = [
  ['badge', 'ป้ายเด่น (เช่น ขายดีอันดับ 1)', 60], ['eyebrow', 'ข้อความเล็กบนหัวข้อ', 80], ['title', 'หัวข้อใหญ่', 60],
  ['subtitle', 'คำอธิบาย', 200], ['price_text', 'ราคา', 40], ['button_text', 'ข้อความบนปุ่ม', 40],
]
export const BANNER_COLORS = [
  ['bg_from', 'พื้นหลัง สีที่ 1'], ['bg_to', 'พื้นหลัง สีที่ 2'], ['title_color', 'สีหัวข้อและราคา'],
  ['text_color', 'สีข้อความ'], ['accent_color', 'สีป้ายเด่นและปุ่ม'], ['accent_text_color', 'สีตัวอักษรบนป้ายและปุ่ม'],
]
const hex = v => /^#[0-9a-f]{6}$/i.test(v ?? '') ? v : '#000000'
const safeLink = v => /^(#\/|https:\/\/)/.test(v ?? '') ? v : ''

export const bannerHtml = b => {
  const images = (b.images ?? []).slice(0, 6)
  const link = safeLink(b.button_link)
  return html`<section class="banner" style="--bf:${hex(b.bg_from)};--bt:${hex(b.bg_to)};--tc:${hex(b.title_color)};--xc:${hex(b.text_color)};--ac:${hex(b.accent_color)};--at:${hex(b.accent_text_color)}">
    <div class="b-copy">
      ${b.badge && html`<span class="b-badge">★ ${b.badge}</span>`}
      ${b.eyebrow && html`<small class="b-eyebrow">${b.eyebrow}</small>`}
      ${b.title && html`<h2 class="b-title">${b.title}</h2>`}
      ${b.subtitle && html`<p class="b-sub">${b.subtitle}</p>`}
      <div class="b-row">${b.price_text && html`<b class="b-price">${b.price_text}</b>`}
        ${b.button_text && link && html`<a class="b-btn" href="${link}">${b.button_text} <span>→</span></a>`}</div>
    </div>
    <div class="b-stage">${images.map((src, i) => html`<img class="b-shirt" style="--i:${i}" src="${src}" alt="">`)}</div>
  </section>`
}
