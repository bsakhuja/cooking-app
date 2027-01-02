import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // captcha.html is the sign-in check the iPhone app loads.
  // Source maps let error reports point at real lines. The source is public anyway.
  build: { sourcemap: true, rolldownOptions: { input: ['index.html', 'captcha.html'] } },
})
