import {fileURLToPath, URL} from 'node:url'
import vue from '@vitejs/plugin-vue'
import {defineConfig} from 'vite'

/** 临时预览配置，核对后删除。 */
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5176,
    proxy: {
      '/ds': {
        target: 'https://www.ausdropship.com.au',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
