import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

export default defineConfig({
  plugins: [react()],
  // Production build: leave out console.log (development keeps them; console.error and console.warn stay)
  esbuild: { pure: ['console.log'] },
})
