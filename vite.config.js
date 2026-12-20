import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'process'

// base:
//   './'    (Standard) relativ – nötig für die Electron-App (lädt dist/index.html per file://)
//   '/aoc/' für die Website leoncordts.de/aoc – setzt der GitHub-Workflow über VITE_BASE
export default defineConfig({
  plugins: [react()],
  base: process.env.VITE_BASE || './',
})
