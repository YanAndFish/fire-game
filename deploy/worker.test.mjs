import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import worker from './worker.mjs'

const token = randomBytes(32).toString('hex')
const revision = 'a'.repeat(40)
const base = '/v/' + 'b'.repeat(40) + '/'

// Node 的 Web Crypto 缺少 Workers 提供的常量时间比较方法。
crypto.subtle.timingSafeEqual ??= timingSafeEqual

/** 在内存中模拟 R2，返回发往同一个游戏站点的请求函数。 */
function site() {
  const files = new Map()
  const env = {
    PUBLISH_DIGEST: createHash('sha256').update(token).digest('hex'),
    GAME: {
      async put(key, stream, options) {
        files.set(key, { ...options, body: await new Response(stream).arrayBuffer(), httpEtag: '"test"' })
      },
      get: key => files.get(key),
      head: key => files.get(key),
    },
  }
  return (path, init) => worker.fetch(new Request('https://game.example' + path, init), env)
}

/** 为测试文件附上发布密钥和提交号。 */
function put(body, key = token) {
  return {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + key, 'X-Game-Revision': revision },
    body,
  }
}

test('错误的发布密钥无法替换首页', async () => {
  const request = site()
  assert.equal((await request('/index.html', put('game'))).status, 204)
  assert.equal((await request('/index.html', put('other', '0'.repeat(64)))).status, 403)
  const response = await request('/')
  assert.equal(await response.text(), 'game')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.equal(response.headers.get('x-game-revision'), revision)
})

test('未发布的资源和非游戏文件返回 404', async () => {
  const request = site()
  assert.equal((await request(base + 'audio/wind.mp3')).status, 404)
  assert.equal((await request(base + 'config.json', put('{}'))).status, 404)
  assert.equal((await request('/assets/index.js', put(''))).status, 404)
})

test('带版本号的模型保留 gzip 编码并允许长期缓存', async () => {
  const request = site()
  const path = base + 'cabin/cabin.glb'
  assert.equal((await request(path, put(gzipSync('model')))).status, 204)
  const head = await request(path, { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.body, null)
  const response = await request(path)
  assert.equal(response.headers.get('content-encoding'), 'gzip')
  assert.equal(response.headers.get('content-type'), 'model/gltf-binary')
  assert.match(response.headers.get('cache-control'), /immutable/)
  assert.equal(gunzipSync(await response.arrayBuffer()).toString(), 'model')
})
