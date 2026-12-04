import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE_PATH is set to "/aniscroll-chat/" by the GitHub Pages workflow.
// Local development and custom-domain deploys can leave it unset.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
})
