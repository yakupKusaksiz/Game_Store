import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_API_BASE': JSON.stringify('http://10.11.20.174:5155/api'),
    'import.meta.env.VITE_HUB_URL': JSON.stringify('http://10.11.20.174:5155/hubs/chat'),
  },
  server: {
    host: '0.0.0.0',
    port: 5173, // Default port
    cors: true
  }
})
