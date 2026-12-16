// ตัวช่วยแอดมิน: อ่านยอดและเลขบัญชีจากรูปสลิปด้วย OCR ในเบราว์เซอร์ของแอดมิน
// shortcut: OCR อ่านผิดได้และรูปที่ถูกแก้ก็หลอกได้ ใช้เป็นตัวช่วยดูประกอบเท่านั้น; ถ้าต้องยืนยันกับธนาคารจริงให้ใช้ EasySlip/SlipOK
export function judge(text, total, accountNo) {
  const amounts = [...new Set([...text.matchAll(/\d{1,3}(?:,\d{3})*\.\d{2}/g)].map(m => +m[0].replace(/,/g, '')))].filter(n => n > 0)
  const acc = (accountNo ?? '').replace(/\D/g, '')
  let account = false
  if (acc.length >= 6) {
    if (text.replace(/[^\d]/g, '').includes(acc)) account = 'full'
    // สลิปมักปิดบังบัญชีเป็น xxx-x-x2645-x เลยเทียบเลขที่เห็น (>=4 หลักติดกัน)
    else if ((text.match(/[xX*][-xX*\d]*/g) ?? []).some(t => (t.match(/\d{4,}/g) ?? []).some(r => acc.includes(r)))) account = 'masked'
  }
  return { amounts, amountOk: amounts.includes(total), account }
}

export async function checkSlip(url, total, accountNo) {
  const img = await (await fetch(url)).blob()
  const { createWorker } = await import('tesseract.js')
  // ไฟล์ OCR เก็บบนโดเมนเราเอง (public/ocr) เพื่อไม่ต้องเปิด CSP ให้ CDN
  const w = await createWorker('eng', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', workerBlobURL: false })
  try { return judge((await w.recognize(img)).data.text, total, accountNo) } finally { await w.terminate() }
}
