import { api } from './api.js'
import { html, baht, date, toCsv, promoRule, STATUS, PAID } from './lib.js'
import { $, view, modal, toast, guard, bindSlips, shirtLines } from './ui.js'
import { checkSlip } from './ocr.js'
import { bannerHtml, heroHtml } from './banner.js'

const TABS = { orders: 'ออเดอร์', summary: 'สรุปยอด', pickup: 'รับเสื้อ', products: 'สินค้า', promos: 'โปรโมชั่น', banner: 'แบนเนอร์', settings: 'ตั้งค่า', logs: 'Log' }
let logged = false
const HERO_FIELDS = [['hero_label', 'ป้ายเล็กบนสุด', 40], ['hero_title', 'หัวข้อ', 60], ['hero_text', 'ข้อความ', 200], ['hero_button', 'ข้อความบนปุ่ม', 40], ['hero_big', 'ตัวอักษรใหญ่จางๆ หลังรูป', 6]]
let statusFilter = ''

const shell = (tab, body) => view(html`<h1>แอดมิน</h1><nav class="tabs">
  ${Object.entries(TABS).map(([k, v]) => html`<a href="#/admin/${k}" aria-current="${k === tab && 'page'}">${v}</a>`)}</nav>${body}`)

const statusOptions = selected => Object.entries(STATUS).map(([k, v]) => html`<option value="${k}" ${k === selected && 'selected'}>${v}</option>`)

const table = (head, rows) => html`<div class="scroll"><table><thead><tr>${head.map(h => html`<th>${h}</th>`)}</tr></thead>
  <tbody>${rows}</tbody></table></div>`

// ออเดอร์เก่าที่นำเข้า (legacy_email) ไม่มีไฟล์สลิปในระบบ มีแค่ลิงก์ Drive เดิม
const slipCell = o => o.slip_path
  ? html`<button class="link" data-slip="${o.slip_path}">ดูสลิป</button> · <button class="link" data-check="${o.slip_path}" data-total="${o.total}">ตรวจยอด</button><br>${o.slip_ref ? html`<small>✓ QR ไม่ซ้ำ</small>` : html`<small class="warn">⚠ ไม่พบ QR สลิป</small>`}`
  : html`<small>ออเดอร์เก่า</small> ${o.slip_url && html`<a href="${o.slip_url}" target="_blank" rel="noopener noreferrer">ดูสลิป (Drive)</a>`}${o.note && html`<br><small class="note" title="${o.note}">${o.note}</small>`}`

const orderTable = list => table(
  [html`<input type="checkbox" id="all" aria-label="เลือกทั้งหมด">`, '#', 'ผู้สั่ง', 'รายการ', 'ยอด', 'สถานะ', 'สลิป'],
  list.map(o => html`<tr data-q="${[o.order_no, o.student_id, o.full_name, o.phone, o.contact].join(' ').toLowerCase()}"><td><input type="checkbox" name="pick" value="${o.id}" aria-label="เลือก #${o.order_no}"></td>
    <td>${o.order_no}<br><small>${date(o.created_at)}</small></td>
    <td>${o.full_name}<br><small>${o.student_id} · ${o.major} ปี ${o.year}<br>${o.phone} · ${o.contact}</small></td>
    <td>${shirtLines(o.items)}</td>
    <td>${baht(o.total)}</td><td><span class="chip ${o.status}">${STATUS[o.status]}</span></td>
    <td>${slipCell(o)}</td></tr>`))

const pickupCard = o => html`<section class="panel pickup-card"><p class="row"><b>#${o.order_no} · ${o.full_name}</b><span class="chip ${o.status}">${STATUS[o.status]}</span></p>
  <p><small>${o.student_id} · ${o.major} ปี ${o.year} · ${o.phone} · ${date(o.created_at)}</small></p>
  ${shirtLines(o.items)}
  <p class="row"><span>${slipCell(o)}</span><b>${baht(o.total)}</b></p>
  ${PAID.includes(o.status) && o.status !== 'completed' && html`<button class="btn" data-done="${o.id}">ส่งมอบแล้ว <span>✓</span></button>`}</section>`

const bulk = html`<div class="bulk"><select id="to" aria-label="สถานะใหม่">${statusOptions('preorder')}</select>
  <button class="btn" id="apply">เปลี่ยนสถานะที่เลือก <span>→</span></button></div>`

function bindOrders(reload, settings) {
  bindSlips()
  for (const b of document.querySelectorAll('[data-check]')) b.onclick = guard(async () => {
    const total = +b.dataset.total
    modal(html`<h2>ตรวจสลิปอัตโนมัติ</h2><p id="chk" role="status">กำลังอ่านสลิป… (ครั้งแรกอาจใช้เวลาสักครู่)</p>
      <p><small>ยอดที่ต้องโอน ${baht(total)} · บัญชีที่ตั้งไว้ ${settings.account_no}<br>ผลนี้เป็นตัวช่วยเท่านั้น อ่านผิดได้ แอดมินต้องเช็กยอดเข้าบัญชีเองทุกครั้ง</small></p>
      <button class="btn" data-close>ปิด <span>✕</span></button>`)
    const r = await checkSlip(await api.slipUrl(b.dataset.check), total, settings)
    const mark = (ok, yes, no) => ok ? `✓ ${yes}` : `⚠ ${no}`
    $('#chk').innerHTML = [
      mark(r.name, 'ชื่อผู้รับตรง', r.name === null ? 'ยังไม่ได้ตั้งชื่อบัญชี' : 'ไม่พบชื่อผู้รับที่ตั้งไว้'),
      mark(r.amountOk, 'ยอดตรง ' + baht(total), r.amounts.length ? 'ยอดไม่ตรง อ่านได้: ' + r.amounts.map(baht).join(', ') : 'อ่านยอดไม่ได้'),
      mark(r.account, r.account === 'full' ? 'พบเลขบัญชีตรงกับที่ตั้งไว้' : 'พบเลขบางส่วนที่ตรงกับบัญชีที่ตั้งไว้ (ไม่รู้ว่าเป็นผู้รับหรือผู้โอน)', 'ไม่พบเลขบัญชีที่ตรงกัน')].join('<br>')
  })
  const picks = () => [...document.querySelectorAll('[name=pick]')].filter(c => !c.closest('tr').hidden)  // เฉพาะแถวที่เห็นอยู่
  if ($('#q')) $('#q').oninput = e => {
    const q = e.target.value.trim().toLowerCase().replace(/^#/, '')
    for (const tr of document.querySelectorAll('tr[data-q]')) tr.hidden = !tr.dataset.q.includes(q)
  }
  if ($('#all')) $('#all').onchange = e => picks().forEach(c => { c.checked = e.target.checked })
  if ($('#apply')) $('#apply').onclick = guard(async () => {
    const ids = picks().filter(c => c.checked).map(c => c.value)
    if (!ids.length) return toast('ยังไม่ได้เลือกออเดอร์')
    if (!confirm(`เปลี่ยน ${ids.length} ออเดอร์เป็น "${STATUS[$('#to').value]}"?`)) return
    await api.setStatus(ids, $('#to').value)
    toast('อัปเดตแล้ว')
    await reload()
  })
}

async function exportCsv() {
  const list = await api.adminOrders(null, true)
  const rows = [['ออเดอร์', 'เวลา', 'ชื่อ', 'รหัสนิสิต', 'เบอร์', 'สาขา', 'ชั้นปี', 'ติดต่อ', 'สินค้า', 'ไซส์', 'ชื่อบนเสื้อ', 'เบอร์', 'จำนวน', 'ราคา/ตัว', 'ส่วนลด', 'ยอดชำระ', 'สถานะ']]
  // ส่วนลด/ยอดชำระใส่แถวแรกของออเดอร์เท่านั้น รวมคอลัมน์ใน Excel จะไม่ซ้ำ
  for (const o of list) o.items.forEach((i, n) => rows.push([o.order_no, date(o.created_at), o.full_name, o.student_id, o.phone, o.major, o.year,
    o.contact, i.product_name, i.size, i.print_name ?? '', i.print_number ?? '', i.qty, i.unit_price, n ? '' : o.discount, n ? '' : o.total, STATUS[o.status]]))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
  a.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

const pages = {
  async orders(data) {
    const list = await api.adminOrders()
    const shown = list.filter(o => !statusFilter || o.status === statusFilter)
    shell('orders', html`<div class="bulk"><input id="q" type="search" placeholder="ค้นหา รหัสนิสิต / ชื่อ / เบอร์ / เลขออเดอร์" aria-label="ค้นหาออเดอร์"><select id="filter" aria-label="กรองสถานะ"><option value="">ทุกสถานะ</option>${statusOptions(statusFilter)}</select>
      <button class="btn ghost" id="export">ส่งออก Excel (CSV) <span>↓</span></button></div>${bulk}${orderTable(shown)}`)
    $('#filter').onchange = guard(async e => { statusFilter = e.target.value; await pages.orders(data, refresh) })
    $('#export').onclick = guard(exportCsv)
    bindOrders(() => pages.orders(data, refresh), data.settings)
  },

  async summary() {
    const list = await api.adminOrders()
    const paid = list.filter(o => PAID.includes(o.status))
    const waiting = list.filter(o => o.status === 'pending_review')
    const sum = l => l.reduce((s, o) => s + o.total, 0)
    const items = {}
    for (const o of paid) for (const i of o.items) {
      const sizes = items[i.product_name] ??= {}
      sizes[i.size] = (sizes[i.size] ?? 0) + i.qty
    }
    const count = sizes => Object.values(sizes).reduce((a, b) => a + b, 0)
    shell('summary', html`<div class="stats">
      <div class="panel"><small>ยอดที่ยืนยันแล้ว</small><b>${baht(sum(paid))}</b><span>${paid.length} ออเดอร์</span></div>
      <div class="panel"><small>จำนวนเสื้อ</small><b>${Object.values(items).reduce((s, x) => s + count(x), 0)}</b><span>ตัว</span></div>
      <div class="panel"><small>รอตรวจสลิป</small><b>${baht(sum(waiting))}</b><span>${waiting.length} ออเดอร์</span></div></div>
      ${table(['แบบ', 'แยกตามไซส์', 'รวม'], Object.entries(items).map(([name, sizes]) => html`<tr><td>${name}</td>
        <td>${Object.entries(sizes).map(([s, n]) => html`<span class="chip">${s}: ${n}</span> `)}</td><td><b>${count(sizes)}</b></td></tr>`))}`)
  },

  async pickup(data, refresh, studentId = '') {
    const list = studentId ? await api.adminOrders(studentId) : []
    shell('pickup', html`<form class="bulk" id="find"><input name="id" value="${studentId}" inputmode="numeric" placeholder="รหัสนิสิต" aria-label="รหัสนิสิต" required autofocus>
      <button class="btn">ค้นหา <span>→</span></button></form>
      ${studentId && (list.length ? list.map(pickupCard) : html`<p class="empty">ไม่พบออเดอร์ของ ${studentId}</p>`)}`)
    $('#find').onsubmit = guard(e => pages.pickup(data, refresh, new FormData(e.target).get('id').trim()))
    for (const b of document.querySelectorAll('[data-done]')) b.onclick = guard(async () => {
      if (!confirm('ยืนยันว่าส่งมอบเสื้อให้เจ้าของออเดอร์นี้แล้ว?')) return
      await api.setStatus([b.dataset.done], 'completed')
      toast('บันทึกว่าส่งมอบแล้ว')
      await pages.pickup(data, refresh, studentId)
    })
    bindOrders(() => pages.pickup(data, refresh, studentId), data.settings)
  },

  async products(data, refresh, editing) {
    const p = data.products.find(x => x.id === editing) ?? { section: 'เสื้อ', sizes: ['S', 'M', 'L', 'XL', '2XL'], active: true, image_paths: [] }
    const local = d => d ? new Date(+new Date(d) - new Date(d).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''
    shell('products', html`<div class="two"><form class="panel" id="product"><h2>${p.id ? 'แก้ไขสินค้า' : 'เพิ่มสินค้า'}</h2>
      <label>ชื่อ<input name="name" value="${p.name}" required maxlength="120"></label>
      <label>หมวด / ช่วงบนหน้าหลัก<input name="section" value="${p.section}" required></label>
      <label>ราคา (บาท)<input name="price" type="number" min="1" value="${p.price}" required></label>
      <label>ไซส์ (คั่นด้วย ,)<input name="sizes" value="${p.sizes.join(',')}" required></label>
      <label>รูปสินค้า (เลือกได้หลายรูป${p.id ? '; เว้นว่าง = ใช้รูปเดิม' : ''})<input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple ${!p.id && 'required'}></label>
      <label>ตารางไซส์ (รูป)<input name="chart" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label class="check"><input name="personalize" type="checkbox" ${p.personalize && 'checked'}> ให้ลูกค้าใส่ชื่อและเบอร์ 00-99 บนหลังเสื้อ</label>
      <label class="check"><input name="free_size" type="checkbox" ${p.free_size && 'checked'}> ให้ลูกค้าพิมพ์ไซส์อื่นนอกรายการได้</label>
      <label class="check"><input name="three" type="checkbox" ${p.shirt_color && 'checked'}> เปิดให้ดูแบบ 3D (เสื้อยืดคอกลม)</label>
      <label>สีเสื้อ 3D<input name="shirt_color" type="color" value="${p.shirt_color ?? '#17141f'}"></label>
      ${[['art_front', 'ลายด้านหน้า'], ['art_back', 'ลายด้านหลัง'], ['art_sleeve', 'ลายแขน']].map(([name, label]) => html`
        <label>${label} (PNG พื้นใส${p[name + '_path'] ? '; เว้นว่าง = ใช้ลายเดิม' : ''})<input name="${name}" type="file" accept="image/png,image/webp"></label>`)}
      <label>คำอธิบาย<textarea name="description">${p.description}</textarea></label>
      <label>รายละเอียด<textarea name="details">${p.details}</textarea></label>
      <label>เริ่มขาย<input name="sale_start" type="datetime-local" value="${local(p.sale_start ?? Date.now())}" required></label>
      <label>ปิดรับ (เว้นว่าง = ไม่กำหนด)<input name="sale_end" type="datetime-local" value="${local(p.sale_end)}"></label>
      <label class="check"><input name="active" type="checkbox" ${p.active && 'checked'}> แสดงบนหน้าเว็บ</label>
      <button class="btn">บันทึก <span>→</span></button></form>
      <div>${table(['สินค้า', 'ราคา', ''], data.products.map(x => html`<tr><td>${x.name}${!x.active && ' (ซ่อน)'}</td><td>${baht(x.price)}</td>
        <td><button class="link" data-edit="${x.id}">แก้ไข</button></td></tr>`))}</div></div>`)
    for (const b of document.querySelectorAll('[data-edit]')) b.onclick = () => pages.products(data, refresh, b.dataset.edit)
    $('#product').onsubmit = guard(async e => {
      const f = new FormData(e.target)
      const files = name => f.getAll(name).filter(x => x.size)
      const images = await Promise.all(files('images').map(api.uploadImage))
      const [chart] = await Promise.all(files('chart').map(api.uploadImage))
      const [front, back, sleeve] = await Promise.all(['art_front', 'art_back', 'art_sleeve']
        .map(async name => (await Promise.all(files(name).map(api.uploadImage)))[0] ?? p[name + '_path'] ?? null))
      await api.saveProduct({
        shirt_color: f.has('three') ? f.get('shirt_color') : null,
        art_front_path: front, art_back_path: back, art_sleeve_path: sleeve,
        ...(p.id && { id: p.id }),
        name: f.get('name'), section: f.get('section'), price: +f.get('price'),
        sizes: f.get('sizes').split(',').map(s => s.trim()).filter(Boolean),
        personalize: f.has('personalize'), free_size: f.has('free_size'),
        image_paths: images.length ? images : p.image_paths,
        size_chart_path: chart ?? p.size_chart_path ?? null,
        description: f.get('description') || null, details: f.get('details') || null,
        sale_start: new Date(f.get('sale_start')).toISOString(),
        sale_end: f.get('sale_end') ? new Date(f.get('sale_end')).toISOString() : null,
        active: f.has('active'),
      })
      toast('บันทึกแล้ว')
      await refresh()
    })
  },

  async promos(data, refresh) {
    const name = id => data.products.find(p => p.id === id)?.name
    shell('promos', html`<div class="two"><form class="panel" id="promo"><h2>เพิ่มคูปอง</h2>
      <fieldset class="pick"><legend>สินค้าที่ร่วมโปร (เลือกหลายสีได้ นับรวมกัน)</legend>
        ${data.products.map(p => html`<label><input type="checkbox" name="product_ids" value="${p.id}"> ${p.name}</label>`)}</fieldset>
      <label>ชื่อคูปอง<input name="label" placeholder="ซื้อ 2 ตัว (สีไหนก็ได้) ลด 50%" required></label>
      <label>รูปแบบ<select name="kind">
        <option value="percent">ลดเป็น %</option><option value="amount">ลดเป็นบาท (ครั้งเดียว)</option>
        <option value="free">แถมฟรีตัวที่ถูกที่สุด (ซื้อ 3 แถม 1 = ครบ 4 ตัว)</option></select></label>
      <label>ซื้อครบ (ตัว)<input name="min_qty" type="number" min="1" value="2" required></label>
      <label>ลด (% หรือ บาท ตามรูปแบบ; แบบแถมไม่ต้องใส่)<input name="value" type="number" min="0" value="50"></label>
      <button class="btn">เพิ่ม <span>→</span></button></form>
      <div>${table(['คูปอง', 'สินค้า', 'สถานะ'], data.promos.map(x => html`<tr><td>${x.label}<br><small>${promoRule(x)}</small></td>
        <td>${x.product_ids.map(name).filter(Boolean).join(' / ')}</td><td><button class="link" data-toggle="${x.id}">${x.active ? 'เปิดอยู่ (กดปิด)' : 'ปิดอยู่ (กดเปิด)'}</button></td></tr>`))}</div></div>`)
    $('#promo').onsubmit = guard(async e => {
      const fd = new FormData(e.target), kind = fd.get('kind'), value = +fd.get('value')
      const product_ids = fd.getAll('product_ids')
      if (!product_ids.length) return toast('เลือกสินค้าอย่างน้อย 1 รายการ')
      if (kind !== 'free' && !value) return toast('ใส่ค่าส่วนลด')
      await api.savePromo({ product_ids, label: fd.get('label'), kind, min_qty: +fd.get('min_qty'),
        percent: kind === 'percent' ? value : 0, amount: kind === 'amount' ? value : 0, active: true })
      await refresh()
    })
    for (const b of document.querySelectorAll('[data-toggle]')) b.onclick = guard(async () => {
      const x = data.promos.find(p => p.id === b.dataset.toggle)
      await api.savePromo({ ...x, active: !x.active })
      await refresh()
    })
  },

  async settings(data, refresh) {
    const s = data.settings
    const field = (name, label, attrs = '') => html`<label>${label}<input name="${name}" value="${s[name]}" ${attrs}></label>`
    shell('settings', html`<form class="panel narrow" id="settings"><h2>บัญชีรับโอนและติดต่อแอดมิน</h2>
      ${field('bank_name', 'ธนาคาร')}${field('account_name', 'ชื่อบัญชี')}${field('account_no', 'เลขบัญชี')}
      ${field('contact_url', 'ลิงก์ติดต่อแอดมิน (LINE / Facebook)', html`type="url" pattern="https://.*"`)}
      <label>ประกาศรับเสื้อ (วัน เวลา สถานที่ สิ่งที่ต้องเตรียม)<textarea name="pickup_info" rows="4" maxlength="500">${s.pickup_info}</textarea></label>
      <button class="btn">บันทึก <span>→</span></button></form>`)
    $('#settings').onsubmit = guard(async e => {
      await api.saveSettings(Object.fromEntries(new FormData(e.target)))
      toast('บันทึกแล้ว')
      await refresh()
    })
  },

  async banner(data, refresh) {
    if (!data.banner) return shell('banner', html`<p class="empty">ยังไม่มีตารางแบนเนอร์ ให้รัน supabase/migrate-banner.sql ใน Supabase ก่อน</p>`)
    const b = data.banner
    shell('banner', html`<form class="panel banner-form" id="bannerform"><h2>แบนเนอร์หน้าแรก</h2>
      <label class="check"><input name="active" type="checkbox" ${b.active && 'checked'}> แสดงแบนเนอร์บนหน้าแรก</label>
      <label>รูปแบนเนอร์ จอคอม (แนะนำกว้าง 1920 สูง 640${b.image_desktop_path ? '; เว้นว่าง = ใช้รูปเดิม' : ''})<input name="image_desktop" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>รูปแบนเนอร์ มือถือ (แนะนำกว้าง 1080 สูง 1080; ไม่ใส่ = ใช้รูปจอคอม${b.image_mobile_path ? '; เว้นว่าง = ใช้รูปเดิม' : ''})<input name="image_mobile" type="file" accept="image/jpeg,image/png,image/webp"></label>
      ${b.image_mobile_path && html`<label class="check"><input name="drop_mobile" type="checkbox"> เลิกใช้รูปมือถือเดิม (ใช้รูปจอคอมแทน)</label>`}
      <label>ลิงก์เมื่อกดแบนเนอร์ (ขึ้นต้น #/ เช่น #/p/รหัสสินค้า หรือ https://; ว่าง = กดไม่ได้)<input name="link" value="${b.link}" pattern="(#/|https://).*"></label>
      <label>คำอธิบายรูป (สำหรับคนที่มองไม่เห็นรูป)<input name="image_alt" value="${b.image_alt}" maxlength="120"></label>
      <h2>กล่องดำ "มารับเสื้อ" ใต้หัวเว็บ</h2>
      <label class="check"><input name="hero_active" type="checkbox" ${b.hero_active && 'checked'}> แสดงกล่องนี้บนหน้าแรก</label>
      ${HERO_FIELDS.map(([name, label, max]) => html`<label>${label}<input name="${name}" value="${b[name]}" maxlength="${max}"></label>`)}
      <label>ลิงก์ปุ่ม (ขึ้นต้น #/ หรือ https://)<input name="hero_link" value="${b.hero_link}" pattern="(#/|https://).*"></label>
      <label>รูปใหญ่ด้านหน้า (PNG พื้นใสจะสวยสุด; เว้นว่าง = ใช้รูปเดิม)<input name="hero_front" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>รูปเล็กด้านหลัง (เว้นว่าง = ใช้รูปเดิม)<input name="hero_back" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <button class="btn">บันทึก <span>→</span></button></form>
      <h2>ตัวอย่างแบนเนอร์ จอคอม</h2><div id="bannerdesk"></div><h2>ตัวอย่างแบนเนอร์ มือถือ</h2><div id="bannermob" style="max-width:390px"></div>
      <h2>ตัวอย่างกล่องดำ</h2><div id="heroprev"></div>`)
    const form = $('#bannerform')
    let desk = b.image_desktop, mob = b.image_mobile, front = b.hero_front, back = b.hero_back
    const values = () => {
      const f = new FormData(form)
      const v = { active: f.has('active'), link: f.get('link').trim(), image_alt: f.get('image_alt').trim(),
        hero_active: f.has('hero_active'), hero_link: f.get('hero_link').trim() }
      for (const [name] of HERO_FIELDS) v[name] = f.get(name).trim()
      return v
    }
    const empty = text => html`<p class="empty">${text}</p>`
    const preview = () => {
      const v = values()
      const m = form.drop_mobile?.checked && !form.image_mobile.files[0] ? null : mob
      $('#bannerdesk').innerHTML = !v.active ? empty('ปิดแบนเนอร์อยู่ หน้าแรกจะไม่แสดงแบนเนอร์') : desk ? bannerHtml({ ...v, image_desktop: desk }) : empty('ยังไม่ได้เลือกรูปจอคอม')
      $('#bannermob').innerHTML = !v.active ? '' : (m || desk) ? bannerHtml({ ...v, image_desktop: m || desk }) : ''
      $('#heroprev').innerHTML = v.hero_active ? heroHtml({ ...v, hero_front: front, hero_back: back }) : empty('ซ่อนกล่องนี้อยู่')
    }
    form.oninput = preview
    form.image_desktop.onchange = () => { const f = form.image_desktop.files[0]; desk = f ? URL.createObjectURL(f) : b.image_desktop; preview() }
    form.image_mobile.onchange = () => { const f = form.image_mobile.files[0]; mob = f ? URL.createObjectURL(f) : b.image_mobile; preview() }
    form.hero_front.onchange = () => { const f = form.hero_front.files[0]; front = f ? URL.createObjectURL(f) : b.hero_front; preview() }
    form.hero_back.onchange = () => { const f = form.hero_back.files[0]; back = f ? URL.createObjectURL(f) : b.hero_back; preview() }
    preview()
    form.onsubmit = guard(async () => {
      const v = values()
      const [dFile] = form.image_desktop.files, [mFile] = form.image_mobile.files
      if (v.link && !/^(#\/|https:\/\/)/.test(v.link)) return toast('ลิงก์ต้องขึ้นต้นด้วย #/ หรือ https://')
      if (v.active && !dFile && !b.image_desktop_path) return toast('เลือกรูปแบนเนอร์จอคอมก่อน')
      if (v.hero_link && !/^(#\/|https:\/\/)/.test(v.hero_link)) return toast('ลิงก์ปุ่มกล่องดำต้องขึ้นต้นด้วย #/ หรือ https://')
      const [fFile] = form.hero_front.files, [bFile] = form.hero_back.files
      v.hero_front_path = fFile ? await api.uploadImage(fFile) : b.hero_front_path ?? null
      v.hero_back_path = bFile ? await api.uploadImage(bFile) : b.hero_back_path ?? null
      v.image_desktop_path = dFile ? await api.uploadImage(dFile) : b.image_desktop_path ?? null
      v.image_mobile_path = mFile ? await api.uploadImage(mFile) : form.drop_mobile?.checked ? null : b.image_mobile_path ?? null
      await api.saveBanner(v)
      toast('บันทึกแล้ว')
      await refresh()
    })
  },

  async logs() {
    const list = await api.logs()
    shell('logs', table(['เวลา', 'ผู้ทำ', 'การกระทำ', 'ข้อมูล'], list.map(l => html`<tr><td>${date(l.at)}</td><td>${l.actor_email}</td><td>${l.action}</td>
      <td>${l.detail && html`<details><summary>ดู</summary><pre>${JSON.stringify(l.detail, null, 1)}</pre></details>`}</td></tr>`)))
  },
}

export async function admin(tab, data, refresh) {
  if (!logged) { await api.logAdminLogin(); logged = true }
  await (pages[tab] ?? pages.orders)(data, refresh)
}
