// เสื้อยืด 3D สร้างจากโค้ด (ไม่ใช้ไฟล์โมเดลของคนอื่น) แล้ววาดสี+ลายลงเป็น texture
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const SPAN = 2.2 // texture ครอบพื้นที่ -1.1..1.1
const SIZE = 1024
const v = (x, y) => new THREE.Vector2(x, y)

function outline(neckDip) {
  const s = new THREE.Shape()
  s.moveTo(-0.28, 0.9)
  for (const [x, y] of [[-0.62, 0.78], [-1.05, 0.36], [-0.83, 0.1], [-0.58, 0.3], [-0.54, -0.2], [-0.57, -1],
    [0.57, -1], [0.54, -0.2], [0.58, 0.3], [0.83, 0.1], [1.05, 0.36], [0.62, 0.78], [0.28, 0.9]]) s.lineTo(x, y)
  s.quadraticCurveTo(0, neckDip, -0.28, 0.9)
  return s
}

const distance = (p, ring) => Math.min(...ring.map((a, i) => {
  const b = ring[(i + 1) % ring.length]
  const ab = b.clone().sub(a)
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1), 0, 1)
  return p.distanceTo(a.clone().addScaledVector(ab, t))
}))

// แผ่นหน้า/หลังโป่งตรงกลาง บรรจบกันที่ขอบ
function panel(neckDip, side, texture) {
  const shape = outline(neckDip)
  const ring = shape.getPoints(10)
  let g = new TessellateModifier(0.07, 10).modify(new THREE.ShapeGeometry(shape, 10))
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g)
  const pos = g.attributes.position
  const uv = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    const puff = Math.sqrt(Math.min(1, distance(v(x, y), ring) / 0.22))
    const fold = 0.008 * Math.sin(x * 9 + y * 4) * puff
    pos.setZ(i, side * (0.19 * puff + fold))
    uv.push((side * x + SPAN / 2) / SPAN, (y + SPAN / 2) / SPAN)
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.92, side: THREE.DoubleSide }))
}

const load = src => new Promise((done, fail) => {
  if (!src) return done(null)
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => done(img)
  img.onerror = () => fail(new Error('art_load'))
  img.src = src
})

// x, y = จุดกลางลายในพิกัดเสื้อ; ลายถูกย่อให้พอดีกรอบ w×h โดยคงสัดส่วน
function stamp(ctx, img, x, y, w, h, angle = 0) {
  if (!img) return
  const k = SIZE / SPAN
  const scale = Math.min(w * k / img.width, h * k / img.height)
  ctx.save()
  ctx.translate((x + SPAN / 2) * k, (SPAN / 2 - y) * k)
  ctx.rotate(angle)
  ctx.drawImage(img, -img.width * scale / 2, -img.height * scale / 2, img.width * scale, img.height * scale)
  ctx.restore()
}

function paint(color, ...stamps) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, SIZE, SIZE)
  for (const s of stamps) stamp(ctx, ...s)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export async function showShirt(box, { color, front, back, sleeve }) {
  const [f, b, s] = await Promise.all([front, back, sleeve].map(load))
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  const side = Math.min(box.clientWidth, innerHeight * 0.6)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(side, side)
  const canvas = renderer.domElement
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'ภาพจำลองเสื้อ 3 มิติ ลากเพื่อหมุน หรือใช้ปุ่มด้านล่าง')
  box.replaceChildren(canvas)

  const scene = new THREE.Scene()
  scene.add(new THREE.AmbientLight(0xffffff, 2.1))
  for (const z of [1, -1]) {
    const light = new THREE.DirectionalLight(0xffffff, 1.1)
    light.position.set(z * 1.5, 1.5, z * 2)
    scene.add(light)
  }
  scene.add(
    panel(0.55, 1, paint(color, [f, 0, 0.05, 0.72, 0.95], [s, 0.8, 0.41, 0.24, 0.24, -0.8])),
    panel(0.8, -1, paint(color, [b, 0, 0.1, 0.8, 1.1])),
  )
  // ขอบคอเสื้อ
  const trim = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.75), roughness: 1 })
  for (const dip of [0.55, 0.8]) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.28, 0.9, 0), new THREE.Vector3(0, dip, 0), new THREE.Vector3(-0.28, 0.9, 0))
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.028, 10), trim))
  }

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20)
  camera.position.set(0, 0, 4.4)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 2.5
  controls.maxDistance = 6
  controls.minPolarAngle = Math.PI * 0.25
  controls.maxPolarAngle = Math.PI * 0.75
  const render = () => renderer.render(scene, camera) // วาดเฉพาะตอนมุมมองเปลี่ยน ไม่กินแบตตอนนิ่ง
  controls.addEventListener('change', render)
  render()

  return {
    turn(angle, absolute) {
      const next = absolute ? angle : controls.getAzimuthalAngle() + angle
      const r = camera.position.length()
      camera.position.set(r * Math.sin(next), 0, r * Math.cos(next))
      controls.update()
    },
    dispose() {
      controls.dispose()
      scene.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose() })
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
