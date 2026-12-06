import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import lessons from './vite.config.ts'

/**
 * Bản build độc lập của TiGO (ThingBot Robot for Good): chỉ trang tigo.html ⇒ `dist-tigo/index.html`, đường dẫn
 * tương đối `./` nên mở được từ máy chủ tĩnh bất kỳ hoặc gói desktop Tauri như TiFa. Bí danh gói ThingBlock lấy của
 * bản bài học (vite.config.ts).
 */
const OUT = 'dist-tigo'

const asIndex = (): Plugin => ({
  name: 'tigo-as-index',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['tigo.html']
    if (!page) this.error('Không thấy tigo.html trong bản build TiGO')
    page.fileName = 'index.html'
    delete bundle['tigo.html']
    bundle['index.html'] = page
  },
})

/** Chỉ chép media/ của scratch-blocks (vùng khối). */
const copyMedia = (): Plugin => ({
  name: 'tigo-media',
  apply: 'build',
  writeBundle() {
    cpSync(resolve(__dirname, 'public', 'media'), resolve(__dirname, OUT, 'media'), { recursive: true, dereference: true })
  },
})

export default defineConfig({
  base: './',
  resolve: lessons.resolve,
  worker: lessons.worker,
  publicDir: false,
  plugins: [asIndex(), copyMedia()],
  build: {
    outDir: OUT,
    emptyOutDir: true,
    rollupOptions: { input: { tigo: resolve(__dirname, 'tigo.html') } },
  },
  preview: { strictPort: true },
})
