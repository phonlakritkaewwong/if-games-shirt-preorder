import { html } from './lib.js'

// แบนเนอร์หน้าแรก: รูปที่ทำไว้แล้ว อัปโหลดที่แอดมิน > แบนเนอร์ (ตาราง banner มีแถวเดียว)
const safeLink = v => /^(#\/|https:\/\/)/.test(v ?? '') ? v : ''

export const bannerHtml = b => {
  if (!b.image_desktop) return ''
  const link = safeLink(b.link)
  const pic = html`<picture>${b.image_mobile && html`<source media="(width <= 720px)" srcset="${b.image_mobile}">`}
    <img src="${b.image_desktop}" alt="${b.image_alt}"></picture>`
  return link ? html`<a class="banner-img" href="${link}">${pic}</a>` : html`<div class="banner-img">${pic}</div>`
}

// กล่องดำ "มารับเสื้อ" ใต้หัวเว็บ แก้ได้ที่แอดมิน > แบนเนอร์ (ยังไม่มีตาราง banner = ใช้ค่าเดิม)
export const HERO_DEFAULT = {
  hero_active: true, hero_label: 'รับเสื้อ', hero_title: 'มารับเสื้อ', hero_text: 'ตรวจสอบสถานะและวันเวลารับเสื้อของคุณ',
  hero_button: 'ดูออเดอร์ของฉัน', hero_link: '#/orders', hero_big: 'IF', hero_front: '/shirts/cut-front.webp', hero_back: '/shirts/cut-back.webp',
}
export const heroHtml = h => {
  if (!h.hero_active) return ''
  const link = safeLink(h.hero_link)
  return html`<div class="hero"><div>${h.hero_label && html`<small>${h.hero_label}</small>`}${h.hero_title && html`<h2>${h.hero_title}</h2>`}
    ${h.hero_text && html`<p>${h.hero_text}</p>`}${h.hero_button && link && html`<a class="btn" href="${link}">${h.hero_button} <span>→</span></a>`}</div>
    <div class="stage">${h.hero_big && html`<i class="big" aria-hidden="true">${h.hero_big}</i>`}
      ${h.hero_back && html`<img data-zoom class="c-back" src="${h.hero_back}" alt="">`}${h.hero_front && html`<img data-zoom class="c-front" src="${h.hero_front}" alt="${h.hero_title}">`}</div></div>`
}
