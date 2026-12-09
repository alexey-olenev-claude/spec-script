import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Разработка: экраны — vite (5173), API — сервис ветклиники (go run ./cmd/vetclinic-dev или cmd/vetclinic) на 8080.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': process.env.VET_API ?? 'http://127.0.0.1:8080' } },
})
