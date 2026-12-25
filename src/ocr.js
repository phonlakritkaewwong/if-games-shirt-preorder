// ตัวช่วยแอดมิน: อ่านยอดและเลขบัญชีจากรูปสลิปด้วย OCR ในเบราว์เซอร์ของแอดมิน
// shortcut: OCR อ่านผิดได้และรูปที่ถูกแก้ก็หลอกได้ ใช้เป็นตัวช่วยดูประกอบเท่านั้น; ถ้าต้องยืนยันกับธนาคารจริงให้ใช้ EasySlip/SlipOK
// ตัดสระบน/ล่างและวรรณยุกต์ที่ OCR อ่านพลาดบ่อย เหลือแต่ตัวอักษรไว้เทียบ
const squash = s => s.replace(/ำ/g, 'า').replace(/[\s.\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').toLowerCase()

// จำนวนตัวอักษรที่ต่างกันน้อยที่สุด ระหว่าง needle กับช่วงใดช่วงหนึ่งใน hay
function distance(needle, hay) {
  let row = Array(hay.length + 1).fill(0)
  for (let i = 1; i <= needle.length; i++) {
    const next = [i]
    for (let j = 1; j <= hay.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (needle[i - 1] === hay[j - 1] ? 0 : 1))
    row = next
  }
  return Math.min(...row)
}

// เทียบชื่อต้นของเจ้าของบัญชีคนแรก เพราะสลิปมักตัดชื่อบัญชีร่วมหรือย่อนามสกุล
export function nameMatches(text, accountName) {
  const first = (accountName ?? '').trim().replace(/^(นางสาว|น\.ส\.|นาง|นาย)\s*/, '').split(/\s+|,/)[0]
  const name = squash(first)
  if (name.length < 3) return null // ไม่ได้ตั้งชื่อบัญชีไว้ = ตรวจไม่ได้
  return distance(name, squash(text)) <= Math.floor(name.length * 0.2)
}

export function judge(text, total, accountNo, accountName) {
  const amounts = [...new Set([...text.matchAll(/\d{1,3}(?:,\d{3})*\.\d{2}/g)].map(m => +m[0].replace(/,/g, '')))].filter(n => n > 0)
  const acc = (accountNo ?? '').replace(/\D/g, '')
  let account = false
  if (acc.length >= 6) {
    if (text.replace(/[^\d]/g, '').includes(acc)) account = 'full'
    // สลิปมักปิดบังบัญชีเป็น xxx-x-x2645-x เลยเทียบเลขที่เห็น (>=4 หลักติดกัน)
    else if ((text.match(/[xX*%][-xX*%\d]*/g) ?? []).some(t => (t.match(/\d{4,}/g) ?? []).some(r => acc.includes(r)))) account = 'masked'
  }
  return { amounts, amountOk: amounts.includes(total), account, name: nameMatches(text, accountName) }
}

// src = ไฟล์ที่ลูกค้าเพิ่งเลือก หรือ URL ของสลิปที่อัปโหลดแล้ว
export async function checkSlip(src, total, settings) {
  const img = typeof src === 'string' ? await (await fetch(src)).blob() : src
  const { createWorker } = await import('tesseract.js')
  // ไฟล์ OCR เก็บบนโดเมนเราเอง (public/ocr) เพื่อไม่ต้องเปิด CSP ให้ CDN
  const w = await createWorker('tha+eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', workerBlobURL: false })
  try { return judge((await w.recognize(img)).data.text, total, settings.account_no, settings.account_name) } finally { await w.terminate() }
}
