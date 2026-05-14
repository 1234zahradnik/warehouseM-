import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Base path matches the GitHub Pages repo name so assets resolve correctly under
// https://1234zahradnik.github.io/warehouseM-/
export default defineConfig({
  plugins: [react()],
  base: '/warehouseM-/',
  server: {
    host: true,
    port: 5173,
  },
})
