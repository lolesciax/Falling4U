import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/output/**'] } },
  define: {
    __HAS_LOCAL_SOUNDTRACK__: existsSync(new URL('./public/audio/fallingforyou.mp3', import.meta.url)),
  },
})
