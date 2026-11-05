import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  // jsdom: Mermaid's parser touches window (matchMedia, initialize) even when
  // only extracting a graph model, not rendering SVG.
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
  },
})
