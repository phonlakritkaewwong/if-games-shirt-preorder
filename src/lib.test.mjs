import assert from 'node:assert/strict'
import { html, price, toCsv, saleState } from './lib.js'

assert.equal(String(html`<b>${'<img onerror=x>"'}</b>${[html`<i>${'&'}</i>`]}`),
  '<b>&#60;img onerror=x&#62;&#34;</b><i>&#38;</i>')

const products = [{ id: 'a', price: 299 }]
const promos = [{ id: 'p', product_ids: ['a'], min_qty: 2, percent: 50 }]
assert.equal(price([{ product_id: 'a', size: 'S', qty: 1 }], products, promos, ['p']).total, 299)
const two = [{ product_id: 'a', size: 'S', qty: 1 }, { product_id: 'a', size: 'M', qty: 2 }]
assert.equal(price(two, products, promos, ['p']).total, 897 - 449)
assert.equal(price(two, products, promos, []).total, 897)

// โปรข้ามสินค้า/ลดบาท/แถมตัวถูกสุด
const two2 = [{ id: 'a', price: 300 }, { id: 'b', price: 200 }]
const mix = [{ product_id: 'a', qty: 1 }, { product_id: 'b', qty: 1 }]
assert.equal(price(mix, two2, [{ id: 'm', product_ids: ['a', 'b'], min_qty: 2, percent: 50 }], ['m']).total, 250)
assert.equal(price(mix, two2, [{ id: 'm', product_ids: ['a', 'b'], min_qty: 2, kind: 'amount', amount: 999 }], ['m']).total, 0)
const three = [{ product_id: 'a', qty: 2 }, { product_id: 'b', qty: 1 }]
assert.equal(price(three, two2, [{ id: 'f', product_ids: ['a', 'b'], min_qty: 3, kind: 'free' }], ['f']).total, 600)
const clash = [{ id: 'm', product_ids: ['a', 'b'], min_qty: 2, percent: 50 }, { id: 'f', product_ids: ['b'], min_qty: 1, kind: 'free' }]
assert.equal(price(mix, two2, clash, ['m', 'f']).applied.length, 1)

assert.ok(toCsv([['=1+1', 'a"b']]).endsWith(`"'=1+1","a""b"`))
assert.equal(saleState({ sale_start: '2020-01-01', sale_end: '2020-01-02' }), 'closed')
const ocr = await import('./ocr.js')
const t1 = ocr.judge('จำนวน: 85.00 บาท ค่าธรรมเนียม 0.00 xxx-x-x2645-x 1,234.50', 85, '123-4-52645-1')
assert.deepEqual(t1.amounts, [85, 1234.5]); assert.ok(t1.amountOk); assert.equal(t1.account, 'masked')
assert.equal(ocr.judge('ยอด 189.00 เลข 123-4-52645-1', 85, '123-4-52645-1').amountOk, false)
assert.equal(ocr.judge('เลข 1234526451', 1, '123-4-52645-1').account, 'full')
assert.equal(ocr.judge('xxx-x-x9999-x', 1, '123-4-52645-1').account, false)
// ชื่อผู้รับ: บัญชีร่วมที่สลิปตัดท้าย, วรรณยุกต์อ่านพลาด, คนละคน (ชื่อสมมติ)
const joint = 'นายสมชาย ใจดี และ นางสาวสมหญิง รักเรียน'
assert.equal(ocr.judge('นายสมชาย ใจดี\nและ\n%%%-%-%6451-% 85.00', 85, '123-4-52645-1', joint).name, true)
assert.equal(ocr.judge('นาย สมซาย ใจด', 85, '', joint).name, true)
assert.equal(ocr.judge('นายวิชัย มั่นคง', 85, '', joint).name, false)
assert.equal(ocr.judge('นายสมชาย', 85, '', '').name, null)
assert.equal(ocr.judge('%%%-%-%6451-%', 1, '123-4-56451-9', joint).account, 'masked')
console.log('lib ผ่าน')
