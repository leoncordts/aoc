import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'
import { plannerPortraits } from './scripts/planner-portraits.mjs'
import { cardArtPlugin } from './scripts/card-art-plugin.mjs'

export default defineConfig({
  plugins: [cardArtPlugin(), plannerPortraits(), react()],
  server: {
    hmr: process.env.AOC_UI_TEST === '1' ? false : undefined,
  },
  // Relative assets work in GitHub Pages subdirectories, Electron file:// URLs,
  // and Capacitor without maintaining a different base path for each target.
  // Der Website-Workflow kann per VITE_BASE (z. B. '/aoc/') einen festen Pfad setzen.
  base: process.env.VITE_BASE || './',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: 'supabase-vendor', test: /node_modules[\\/]@supabase[\\/]/, priority: 20 },
            { name: 'peer-vendor', test: /node_modules[\\/](peerjs|webrtc-adapter)[\\/]/, priority: 20 },
            { name: 'icons-vendor', test: /node_modules[\\/]lucide-react[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
})
