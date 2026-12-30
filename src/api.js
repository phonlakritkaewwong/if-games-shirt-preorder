import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

function real() {
  const sb = createClient(url, key, { auth: { flowType: 'pkce' } })
  const ok = ({ data, error }) => { if (error) throw error; return data }
  const publicUrl = path => path && (path.startsWith('/') ? path : sb.storage.from('products').getPublicUrl(path).data.publicUrl) // ขึ้นต้นด้วย / = ไฟล์ที่มากับเว็บ
  const user = async () => (await sb.auth.getSession()).data.session?.user
  const upload = async (bucket, prefix, file) => {
    const path = `${prefix}${crypto.randomUUID()}.${file.type.split('/')[1]}`
    ok(await sb.storage.from(bucket).upload(path, file))
    return path
  }

  return {
    async session() {
      const u = await user()
      if (!u) return null
      const admin = ok(await sb.from('admins').select('user_id').eq('user_id', u.id))
      return { id: u.id, email: u.email, isAdmin: admin.length > 0 }
    },
    login: async () => ok(await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin, queryParams: { hd: 'go.buu.ac.th', prompt: 'select_account' } },
    })),
    logout: async () => ok(await sb.auth.signOut()),
    async catalog() {
      const [products, promos, settings, banner] = await Promise.all([
        sb.from('products').select('*').order('sale_start', { ascending: false }),
        sb.from('promotions').select('*'),
        sb.from('settings').select('*').single(),
        sb.from('banner').select('*').maybeSingle(),
      ])
      // ยังไม่ได้รัน migrate-banner.sql = ไม่มีแบนเนอร์ หน้าเว็บส่วนอื่นยังทำงานปกติ
      const b = banner.error ? null : banner.data
      return {
        products: ok(products).map(p => ({ ...p, images: p.image_paths.map(publicUrl), size_chart: publicUrl(p.size_chart_path),
          art: { color: p.shirt_color, front: publicUrl(p.art_front_path), back: publicUrl(p.art_back_path), sleeve: publicUrl(p.art_sleeve_path) } })),
        promos: ok(promos),
        settings: ok(settings),
        banner: b && { ...b, image_desktop: publicUrl(b.image_desktop_path), image_mobile: publicUrl(b.image_mobile_path),
          hero_front: publicUrl(b.hero_front_path), hero_back: publicUrl(b.hero_back_path) },
      }
    },
    getProfile: async () => ok(await sb.from('profiles').select('*').eq('user_id', (await user()).id).maybeSingle()),
    saveProfile: async p => ok(await sb.from('profiles').upsert({ ...p, user_id: (await user()).id })),
    async placeOrder(items, promoIds, file, total, slipRef = null) {
      const path = await upload('slips', `${(await user()).id}/`, file)
      return ok(await sb.rpc('place_order', { p_items: items, p_promo_ids: promoIds, p_slip_path: path, p_expected_total: total, p_slip_ref: slipRef }))
    },
    // กรองด้วย แม้ RLS บังคับอยู่แล้ว; ออเดอร์เก่าที่นำเข้าผูกด้วยอีเมล
    async myOrders() {
      const u = await user()
      return ok(await sb.from('orders').select('*, items:order_items(*)')
        .or(`user_id.eq.${u.id},legacy_email.eq.${u.email.toLowerCase()}`).order('created_at', { ascending: false }))
    },
    slipUrl: async path => ok(await sb.storage.from('slips').createSignedUrl(path, 60)).signedUrl,

    logAdminLogin: async () => ok(await sb.rpc('log_admin_login')),
    adminOrders: async (studentId = null, isExport = false) =>
      ok(await sb.rpc('admin_list_orders', { p_student_id: studentId, p_export: isExport })),
    setStatus: async (ids, status) => ok(await sb.rpc('set_order_status', { p_ids: ids, p_status: status })),
    uploadImage: file => upload('products', '', file),
    saveProduct: async p => ok(await sb.from('products').upsert(p)),
    savePromo: async p => ok(await sb.from('promotions').upsert(p)),
    saveSettings: async s => ok(await sb.from('settings').update(s).eq('id', true)),
    saveBanner: async b => ok(await sb.from('banner').update(b).eq('id', true)),
    logs: async () => ok(await sb.from('audit_log').select('*').order('id', { ascending: false }).limit(200)),
  }
}

// โหมดตัวอย่างมีเฉพาะตอน dev; build จริงที่ไม่มีค่า .env จะ error ทันที
async function pick() {
  if (url && key) return real()
  if (import.meta.env.DEV) return (await import('./demo.js')).default
  throw new Error('missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY')
}
export const isDemo = import.meta.env.DEV && !(url && key)
export const api = await pick()
