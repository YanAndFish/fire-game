import { readFile } from 'node:fs/promises'
import { gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { defineConfig } from 'vite'

const model = 'cabin/cabin.glb'

export default defineConfig({
  plugins: [{
    name: 'cabin-gzip',
    /** 在静态目录提供压缩副本。普通 GLB 也可以直接交给模型查看器。 */
    async generateBundle() {
      const bytes = await readFile(new URL('./public/' + model, import.meta.url))
      this.emitFile({ type: 'asset', fileName: model + '.gz', source: await promisify(gzip)(bytes) })
    },
    /** 预览时按浏览器支持的编码选择副本，Vite 会为 .gz 响应设置 Content-Encoding。 */
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === server.config.base + model) {
          res.appendHeader('Vary', 'Accept-Encoding')
          const accepts = req.headers['accept-encoding'] ?? ''
          if (!req.headers.range && accepts.split(',').some(value => value.trim() === 'gzip')) req.url += '.gz'
        }
        next()
      })
    },
  }],
})
