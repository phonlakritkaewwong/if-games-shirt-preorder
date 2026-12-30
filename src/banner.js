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
