import { defineConfig, loadEnv } from 'vite'

// กัน build ที่ไม่มีค่า Supabase ซึ่งจะได้เว็บหน้าขาว
export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd())
  if (command === 'build' && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY))
    throw new Error('ยังไม่ได้ตั้ง VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY ในไฟล์ .env')
  return {}
})
