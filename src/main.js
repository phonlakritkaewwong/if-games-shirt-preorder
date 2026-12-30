import './style.css'
import { api, isDemo } from './api.js'
import { admin } from './admin.js'
import { html, baht, date, price, saleState, printText, STATUS, STEPS } from './lib.js'
import { $, view, modal, toast, guard, bindSlips, shirtLines } from './ui.js'
import { readSlipRef } from './slip.js'
import { bannerHtml } from './banner.js'
import { checkSlip } from './ocr.js'

const store = {
  get cart() { return JSON.parse(localStorage.getItem('cart') ?? '[]') },
  set cart(v) { localStorage.setItem('cart', JSON.stringify(v)); badge() },
  get promos() { return JSON.parse(localStorage.getItem('promos') ?? '[]') },
  set promos(v) { localStorage.setItem('promos', JSON.stringify(v)) },
}
let data, me
const badge = () => { $('#count').textContent = store.cart.reduce((s, l) => s + l.qty, 0) || '' }
const live = () => data.products.filter(p => p.active)
const calc = () => price(store.cart, live().filter(p => saleState(p) === 'open'), data.promos, store.promos)

const saleText = p => ({
  soon: `เปิดพรีออเดอร์ ${date(p.sale_start)}`,
  closed: 'ปิดรับพรีออเดอร์แล้ว · มารับเสื้อตามประกาศ',
  open: p.sale_end ? `พรีออเดอร์ถึง ${date(p.sale_end)}` : 'เปิดพรีออเดอร์',
})[saleState(p)]

const card = p => html`<a class="card" href="#/p/${p.id}">
  <span class="shot"><img src="${p.images[0]}" alt="${p.name}" loading="lazy">
    ${p.images[1] && html`<img class="alt" src="${p.images[1]}" alt="" loading="lazy">`}</span>
  ${saleState(p) === 'closed' ? html`<b>สินค้ารอบที่ผ่านมา</b>` : html`<b>${baht(p.price)}</b>`}<span>${p.name}</span><small>${saleText(p)}</small></a>`

const others = skip => html`<div class="grid">${live().filter(p => p.id !== skip && saleState(p) === 'open').slice(0, 4).map(card)}</div>`

function home() {
  const sections = [...new Set(live().map(p => p.section))]
  view(html`${data.banner?.active && bannerHtml(data.banner)}<div class="street"><h1>PICK-UP <span>KLUNGSHIRT</span></h1></div>
    <div class="hero"><div><small>รับเสื้อ</small><h2>มารับเสื้อ</h2><p>ตรวจสอบสถานะและวันเวลารับเสื้อของคุณ</p><a class="btn" href="#/orders">ดูออเดอร์ของฉัน <span>→</span></a></div><div class="stage"><i class="big" aria-hidden="true">IF</i><img data-zoom class="c-back" src="/shirts/cut-back.webp" alt="เสื้อโปโล IF ด้านหลัง"><img data-zoom class="c-front" src="/shirts/cut-front.webp" alt="เสื้อโปโล IF Limited Edition"></div></div>
    ${data.settings.pickup_info && html`<p class="notice"><b>ประกาศรับเสื้อ</b>
${data.settings.pickup_info}</p>`}
    <nav class="tabs">${sections.map((s, i) => html`<button data-go="${i}">${s}</button>`)}</nav>
    ${sections.map((s, i) => {
      const list = live().filter(p => p.section === s)
      return html`<section id="s${i}"><h2>${s} <sup>${list.length}</sup></h2><div class="grid">${list.map(card)}</div></section>`
    })}
    ${!sections.length && html`<p class="empty">ยังไม่มีสินค้าเปิดขาย</p>`}`)
  for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => $('#s' + b.dataset.go).scrollIntoView({ behavior: 'smooth' })
}

// สินค้าชื่อ "… สี X" ที่ขึ้นต้นเหมือนกัน = สีต่างของรุ่นเดียวกัน (ระบบยังไม่มีตัวเลือกสีในสินค้าเดียว)
const colorName = n => n.split(' สี')[1]
function colors(p) {
  if (!colorName(p.name)) return ''
  const base = p.name.split(' สี')[0]
  const list = live().filter(x => colorName(x.name) && x.name.split(' สี')[0] === base)
  if (list.length < 2) return ''
  return html`<div class="colors"><b>สี ${colorName(p.name)}</b>${list.map(x => html`<a href="#/p/${x.id}" class="${x.id === p.id && 'on'}" title="${colorName(x.name)}" aria-label="สี${colorName(x.name)}"><img src="${x.images[0]}" alt=""></a>`)}</div>`
}

function product(id) {
  const p = live().find(x => x.id === id)
  if (!p) return view(html`<p class="empty">ไม่พบสินค้า <a href="#/">กลับหน้าหลัก</a></p>`)
  const promos = data.promos.filter(x => x.product_ids.includes(p.id) && x.active)
  view(html`<article class="product">
    <div class="gallery">${p.images.map(src => html`<img data-zoom src="${src}" alt="${p.name}">`)}</div>
    <div class="buy">
      <small>${p.section}</small><h1>${p.name.split(" สี")[0]}</h1>${saleState(p) !== 'closed' && html`<p class="price">${baht(p.price)}</p>`}
      ${promos.map(x => html`<p class="promo">โปรโมชั่น: ${x.label}</p>`)}
      <p>${saleText(p)}</p>
      ${p.art.color && html`<button class="btn ghost" id="view3d">ดูแบบ 3D <span>⟳</span></button>`}
      ${colors(p)}
      <fieldset class="sizes"><legend>เลือกไซส์</legend>
        ${p.sizes.map(s => html`<label><input type="radio" name="size" value="${s}"><span>${s}</span></label>`)}
        ${p.free_size && html`<label><input type="radio" name="size" value=""><span>ไซส์อื่น</span></label>
          <input id="othersize" maxlength="30" placeholder="ระบุไซส์ที่ต้องการ เช่น 7XL" aria-label="ไซส์อื่น" hidden>`}</fieldset>
      ${p.personalize && html`<fieldset class="print"><legend>ชื่อและเบอร์บนหลังเสื้อ</legend>
        <label>ชื่อ (แทนคำว่า NAME)<input id="pname" maxlength="15" placeholder="ไม่เกิน 15 ตัวอักษร" autocomplete="off"></label>
        <label>เบอร์ (00-99)<input id="pnum" inputmode="numeric" maxlength="2" pattern="[0-9]{2}" placeholder="เช่น 07" autocomplete="off"></label></fieldset>`}
      <button class="btn" id="add" ${saleState(p) !== 'open' && 'disabled'}>เพิ่มลงตะกร้า <span>→</span></button>
      ${p.size_chart && html`<details><summary>ตารางไซส์</summary><img src="${p.size_chart}" alt="ตารางไซส์ ${p.name}"></details>`}
      ${p.description && html`<details open><summary>คำอธิบาย</summary><p>${p.description}</p></details>`}
      ${p.details && html`<details><summary>รายละเอียด</summary><p>${p.details}</p></details>`}
    </div></article>
    <h2>สินค้าอื่นๆ</h2>${others(p.id)}`)
  if (p.art.color) $('#view3d').onclick = guard(() => view3d(p))
  const other = $('#othersize')
  if (other) for (const r of document.querySelectorAll('input[name=size]')) r.onchange = () => { other.hidden = r.value !== '' || !r.checked }
  $('#add').onclick = () => {
    const picked = $('input[name=size]:checked')
    if (!picked) return toast('เลือกไซส์ก่อน')
    const size = picked.value || other?.value.trim()
    if (!size) return toast('ระบุไซส์ที่ต้องการ')
    const extra = {}
    if (p.personalize) {
      extra.print_name = $('#pname').value.trim()
      extra.print_number = $('#pnum').value.trim()
      if (!extra.print_name) return toast('ใส่ชื่อบนหลังเสื้อก่อน')
      if (!/^[0-9]{2}$/.test(extra.print_number)) return toast('ใส่เบอร์ 2 หลัก 00-99 เช่น 07')
    }
    const cart = store.cart
    const line = cart.find(l => l.product_id === p.id && l.size === size && (l.print_name ?? '') === (extra.print_name ?? '') && (l.print_number ?? '') === (extra.print_number ?? ''))
    if (line) line.qty = Math.min(20, line.qty + 1)
    else cart.push({ product_id: p.id, size, qty: 1, ...extra })
    store.cart = cart
    $('#count').animate?.([{ scale: 1 }, { scale: 1.5 }, { scale: 1 }], 350)
    const t = calc()
    modal(html`<h2>เพิ่มลงในตะกร้าแล้ว!</h2>
      <div class="added"><img src="${p.images[0]}" alt=""><div><b>${p.name}</b><p>${baht(p.price)}<br>ไซส์ ${size}${extra.print_name && html`<br>${printText(extra)}`}</p></div>
        <div><p class="row"><span>ยอดรวมในตะกร้า</span><b>${baht(t.total)}</b></p>
        <a class="btn" href="#/cart">ดูตะกร้า <span>→</span></a><a class="btn ghost" href="#/checkout">สั่งซื้อเลย <span>→</span></a><button class="link" data-close>เลือกซื้อต่อ</button></div></div>
      <h3>สินค้าอื่นๆ</h3>${others(p.id)}`)
  }
}

// โหลดไลบรารี 3D เฉพาะตอนกดดู
async function view3d(p) {
  const { showShirt } = await import('./shirt3d.js')
  modal(html`<h2>${p.name}</h2><div id="three" class="three">กำลังโหลด…</div>
    <div class="turns"><button data-turn="-0.52">↶ หมุนซ้าย</button><button data-view="0">ด้านหน้า</button>
    <button data-view="3.14159">ด้านหลัง</button><button data-turn="0.52">หมุนขวา ↷</button></div>
    <small>ภาพจำลอง สีและตำแหน่งลายอาจต่างจากเสื้อจริงเล็กน้อย</small>`)
  const box = $('#three')
  const shirt = await showShirt(box, p.art)
  if (!box.isConnected || !$('#modal').open) return shirt.dispose()
  for (const b of document.querySelectorAll('.turns button')) b.onclick = () =>
    b.dataset.view ? shirt.turn(+b.dataset.view, true) : shirt.turn(+b.dataset.turn)
  $('#modal').addEventListener('close', () => shirt.dispose(), { once: true })
}

function cart() {
  const t = calc()
  const open = new Set(t.lines.map(l => l.product_id))
  const lines = store.cart.filter(l => open.has(l.product_id))
  if (lines.length !== store.cart.length) { store.cart = lines; toast('เอาสินค้าที่ปิดรับแล้วออกจากตะกร้า') }
  if (!lines.length) return view(html`<p class="empty">ตะกร้าว่าง <a href="#/">เลือกดูสินค้า</a></p>`)
  const coupons = data.promos.filter(x => x.active && x.product_ids.some(id => open.has(id)))
  view(html`<h1>ตะกร้าของคุณ</h1><div class="two">
    <ul class="lines">${t.lines.map((l, i) => html`<li>
      <a href="#/p/${l.product_id}"><img src="${l.product.images[0]}" alt=""></a>
      <div><b>${l.product.name}</b><p>ไซส์ ${l.size}${l.print_name && ` · ${printText(l)}`} · ${baht(l.product.price)}</p>
        <span class="qty"><button data-i="${i}" data-d="-1" aria-label="ลดจำนวน">−</button><b>${l.qty}</b><button data-i="${i}" data-d="1" aria-label="เพิ่มจำนวน">+</button></span>
        <a href="#/p/${l.product_id}">${l.print_name ? 'เพิ่มตัวอื่น' : 'เพิ่มไซส์อื่น'}</a></div>
      <button class="x" data-i="${i}" data-d="0" aria-label="ลบ">✕</button></li>`)}</ul>
    <aside class="panel"><h2>สรุปคำสั่งซื้อ</h2>
      ${coupons.length > 0 && html`<h3>คูปองโปรโมชั่น</h3>${coupons.map(c => {
        const on = t.applied.some(a => a.id === c.id)
        const have = t.lines.filter(l => c.product_ids.includes(l.product_id)).reduce((s, l) => s + l.qty, 0)
        const names = c.product_ids.map(id => live().find(p => p.id === id)?.name).filter(Boolean).join(' / ')
        return html`<button class="coupon" data-promo="${c.id}" aria-pressed="${on}" ${have < c.min_qty && 'disabled'}>
          <b>${c.label}</b><small>${names} ·
          ${have < c.min_qty ? `ซื้อเพิ่มอีก ${c.min_qty - have} ตัว` : on ? 'ใช้แล้ว ✓' : 'กดเพื่อใช้'}</small></button>`
      })}`}
      <p class="row"><span>ราคาสินค้า</span><span data-n="${t.subtotal}" data-k="sub">${baht(t.subtotal)}</span></p>
      ${t.discount > 0 && html`<p class="row sale"><span>ส่วนลด</span><span>−${baht(t.discount)}</span></p>`}
      <p class="row total"><span>ยอดชำระ</span><b data-n="${t.total}" data-k="total">${baht(t.total)}</b></p>
      <a class="btn" href="#/checkout">สั่งซื้อ <span>→</span></a><a href="#/">เลือกดูสินค้าอื่น</a></aside></div>`)
  for (const b of document.querySelectorAll('[data-i]')) b.onclick = () => {
    const next = store.cart
    const { i, d } = b.dataset
    next[i].qty = +d ? Math.max(1, Math.min(20, next[i].qty + +d)) : 0
    store.cart = next.filter(l => l.qty)
    cart()
  }
  for (const b of document.querySelectorAll('[data-promo]')) b.onclick = () => {
    const id = b.dataset.promo
    const mine = coupons.find(c => c.id === id).product_ids
    // หนึ่งสินค้าใช้ได้หนึ่งคูปอง: เอาคูปองที่ซ้อนกันออก
    const rest = store.promos.filter(x => !coupons.find(c => c.id === x)?.product_ids.some(p => mine.includes(p)))
    store.promos = store.promos.includes(id) ? rest : [...rest, id]
    cart()
  }
}

const needLogin = title => {
  view(html`<div class="panel narrow center"><h1>${title}</h1><p>เข้าสู่ระบบด้วยอีเมลมหาวิทยาลัย (@go.buu.ac.th)</p>
    <button class="btn" id="login">เข้าสู่ระบบด้วย Google <span>→</span></button></div>`)
  $('#login').onclick = guard(async () => {
    sessionStorage.setItem('back', location.hash)
    await api.login()
    await refresh()
  })
}

async function checkout() {
  if (!me) return needLogin('เข้าสู่ระบบเพื่อสั่งซื้อ')
  // is_buu() ใน schema.sql เป็นคนตัดสินจริง ตรงนี้แค่บอกสาเหตุก่อนกรอกฟอร์ม
  if (!me.email.toLowerCase().endsWith('@go.buu.ac.th')) {
    view(html`<div class="panel narrow center"><h1>บัญชีนี้สั่งซื้อไม่ได้</h1><p>คุณเข้าสู่ระบบด้วย ${me.email} สั่งซื้อได้เฉพาะบัญชี @go.buu.ac.th</p>
      <button class="btn" id="switch">ออกจากระบบเพื่อเปลี่ยนบัญชี <span>→</span></button></div>`)
    $('#switch').onclick = () => $('#auth').click()
    return
  }
  const t = calc()
  if (!t.lines.length) { location.hash = '#/cart'; return }
  const p = await api.getProfile() ?? {}
  const s = data.settings
  const field = (name, label, attrs = '') => html`<label>${label}<input name="${name}" value="${p[name]}" required ${attrs}></label>`
  view(html`<h1>ชำระเงิน</h1><form class="two" id="pay">
    <div class="panel"><h2>1. ข้อมูลผู้สั่ง</h2>
      ${field('full_name', 'ชื่อ-นามสกุล', html`maxlength="100" autocomplete="name"`)}
      ${field('phone', 'เบอร์โทร', html`inputmode="numeric" pattern="[0-9]{9,10}" title="ตัวเลข 9-10 หลัก"`)}
      ${field('major', 'สาขา', html`maxlength="100"`)}
      ${field('year', 'ชั้นปี', html`type="number" min="1" max="8"`)}
      <label>รหัสนิสิต<input value="${me.email.split('@')[0]}" readonly></label>
      ${field('contact', 'ช่องทางติดต่อ (LINE / IG / FB)', html`maxlength="200"`)}
      <p><small>ข้อมูลในหน้านี้และรูปสลิปใช้เพื่อตรวจการชำระเงิน จัดการคำสั่งซื้อ และส่งมอบเสื้อ โดยแอดมินของร้านเห็นข้อมูลได้ หากต้องการแก้ไขหรือลบข้อมูล กรุณาติดต่อแอดมิน</small></p></div>
    <div class="panel"><h2>2. โอนเงิน</h2>
      <div class="bank"><strong class="bankname">${/กรุงไทย|krung ?thai|ktb/i.test(s.bank_name) && html`<img src="/banks/ktb.png" alt="" width="48" height="48">`}${s.bank_name}</strong><b>${s.account_no}</b><span>${s.account_name}</span>
        <button type="button" class="link" id="copy">คัดลอกเลขบัญชี</button></div>
      <p class="row total"><span>ยอดที่ต้องโอน</span><b>${baht(t.total)}</b></p>
      <ul>${t.lines.map(l => html`<li>${l.product.name} ไซส์ ${l.size}${l.print_name && ` · ${printText(l)}`} × ${l.qty}</li>`)}</ul>
      <h2>3. แนบสลิป</h2>
      <label>รูปสลิป (JPG/PNG ไม่เกิน 5 MB)<input type="file" name="slip" accept="image/jpeg,image/png,image/webp" required></label>
      <p id="slipcheck" role="status" style="white-space: pre-line"></p>
      <button class="btn">ยืนยันการสั่งซื้อ <span>→</span></button></div></form>`)
  $('#copy').onclick = guard(async () => { await navigator.clipboard.writeText(s.account_no); toast('คัดลอกแล้ว') })
  // ตรวจชื่อผู้รับกับยอดทันทีที่แนบ: แค่เตือน ไม่ห้ามส่ง เพราะ OCR อ่านผิดได้
  const input = $('[name=slip]'), out = $('#slipcheck')
  input.onchange = async () => {
    const file = input.files[0]
    out.className = ''
    out.textContent = file ? 'กำลังตรวจสลิป…' : ''
    if (!file || file.size > 5242880) return
    let text, bad = true
    try {
      const r = await checkSlip(file, t.total, s)
      bad = !r.amountOk || r.name === false
      text = [
        r.name === null ? '' : r.name ? '✓ ชื่อผู้รับตรง' : '⚠ ไม่พบชื่อบัญชีผู้รับบนสลิป',
        r.amountOk ? '✓ ยอดตรง ' + baht(t.total) : '⚠ ยอดบนสลิปไม่ตรงกับ ' + baht(t.total),
        bad ? 'กรุณาตรวจว่าแนบสลิปถูกใบ ถ้าถูกแล้วส่งได้เลย แอดมินจะตรวจอีกครั้ง' : '',
      ].filter(Boolean).join('\n')
    } catch (err) {
      console.error(err)
      text = 'ตรวจอัตโนมัติไม่ได้ ส่งได้เลย แอดมินจะตรวจอีกครั้ง'
    }
    if (input.files[0] !== file) return // เปลี่ยนไฟล์ระหว่างตรวจ
    out.className = bad ? 'warn' : ''
    out.textContent = text
  }
  $('#pay').onsubmit = guard(async e => {
    const f = new FormData(e.target)
    const slip = f.get('slip')
    f.delete('slip')
    if (slip.size > 5242880) return toast('ไฟล์สลิปใหญ่เกิน 5 MB')
    await api.saveProfile({ ...Object.fromEntries(f), year: +f.get('year') })
    const items = t.lines.map(({ product_id, size, qty, print_name, print_number }) => ({ product_id, size, qty, print_name, print_number }))
    await api.placeOrder(items, t.applied.map(a => a.id), slip, t.total, await readSlipRef(slip))
    store.cart = []
    store.promos = []
    history.replaceState(null, '', '#/orders')
    await render()
    modal(html`<h2>สั่งซื้อสำเร็จ 🎉</h2><p>ได้รับสลิปแล้ว รอแอดมินตรวจสอบยอดเงิน ติดตามสถานะได้ที่หน้า "ออเดอร์ของฉัน"</p>
      <button class="btn" data-close>ติดตามสถานะ <span>→</span></button><h3>สินค้าอื่นที่น่าสนใจ</h3>${others()}`)
  })
}

async function orders() {
  if (!me) return needLogin('ออเดอร์ของฉัน')
  const list = await api.myOrders()
  view(html`<h1>ออเดอร์ของฉัน</h1>${list.map(o => html`<section class="panel order">
    <p class="row"><b>#${o.order_no}</b><small>${date(o.created_at)}</small></p>
    <p><span class="chip ${o.status}">${STATUS[o.status]}</span> ${o.full_name}</p>
    ${data.settings.pickup_info && ['preorder', 'producing', 'shipping', 'ready'].includes(o.status) && html`<p class="notice"><b>ประกาศรับเสื้อ</b>
${data.settings.pickup_info}</p>`}
    ${o.status === 'ready' && html`<div class="pickup"><b>มารับเสื้อได้แล้ว</b><span>แจ้งรหัสนิสิตกับแอดมิน</span><strong>${o.student_id}</strong></div>`}
    ${STEPS.includes(o.status) && html`<ol class="steps">${STEPS.map((s, i) => html`<li style="--i:${i}" class="${i <= STEPS.indexOf(o.status) && 'done'}">${STATUS[s]}</li>`)}</ol>`}
    ${shirtLines(o.items)}
    <p class="row">${o.slip_path ? html`<button class="link" data-slip="${o.slip_path}">ดูสลิป</button>` : html`<span></span>`}<b>${baht(o.total)}</b></p></section>`)}
    ${!list.length && html`<p class="empty">ยังไม่มีคำสั่งซื้อ <a href="#/">เลือกดูสินค้า</a></p>`}`)
  bindSlips()
}

async function render() {
  const [, route = '', arg] = location.hash.split('/')
  const page = { '': home, p: () => product(arg), cart, checkout, orders, admin: () => me?.isAdmin ? admin(arg, data, refresh) : needLogin('สำหรับแอดมิน') }[route] ?? home
  await guard(page)()
}

async function refresh() {
  ;[me, data] = await Promise.all([api.session(), api.catalog()])
  $('#auth').textContent = me ? 'ออกจากระบบ' : 'เข้าสู่ระบบ'
  $('#admin').hidden = !me?.isAdmin
  const contact = $('#contact')
  contact.hidden = !data.settings.contact_url
  contact.href = data.settings.contact_url
  await render()
}

$('#demo').hidden = !isDemo
$('#auth').onclick = guard(async () => {
  if (me) await api.logout()
  else await api.login()
  await refresh()
})
await guard(async () => {
  await refresh()
  badge()
  const back = sessionStorage.getItem('back')
  if (back && me) { sessionStorage.removeItem('back'); location.hash = back }
})()
document.addEventListener('click', e => { const i = e.target.closest('img[data-zoom]'); if (i) modal(html`<img class="zoomed" src="${i.src}" alt="${i.alt}">`) })
addEventListener('hashchange', () => { $('#modal').close(); scrollTo(0, 0); render() })
