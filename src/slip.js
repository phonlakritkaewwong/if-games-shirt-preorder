// อ่าน QR บนสลิปโอนเงิน (mini-QR ของธนาคาร) เพื่อเอาเลขอ้างอิงไว้กันสลิปใบเดิมถูกใช้ซ้ำ
// shortcut: ตรวจแค่ว่ามี QR ทรงสลิปและไม่ซ้ำ ไม่ได้ยืนยันกับธนาคารว่าโอนจริง/ยอดตรง; อัปเกรดเป็น EasySlip/SlipOK ถ้าต้องการ
export async function readSlipRef(file) {
  try {
    const [{ default: jsQR }, bmp] = await Promise.all([import('jsqr'), createImageBitmap(file)])
    const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k)
    c.height = Math.round(bmp.height * k)
    const g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(bmp, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height)
    const text = jsQR(d.data, d.width, d.height)?.data
    return /^00\d\d0006000001/.test(text ?? '') ? text : null
  } catch { return null }
}
