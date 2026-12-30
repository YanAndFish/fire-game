const encoder = new TextEncoder()
const revisionPattern = /^[0-9a-f]{40}$/
const assetPattern = /^v\/[0-9a-f]{40}\/(?:assets\/[\w.-]+\.(?:css|js)|audio\/[\w-]+\.mp3|cabin\/(?:cabin\.glb|flame\.png|indirect\.bin))$/
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  glb: 'model/gltf-binary',
  png: 'image/png',
  bin: 'application/octet-stream',
  mp3: 'audio/mpeg',
}

/** 校验 Actions 发来的发布密钥。Worker 只保存密钥的 SHA-256 摘要。 */
async function canPublish(request, digest) {
  const auth = request.headers.get('authorization') ?? ''
  if (!/^Bearer [0-9a-f]{64}$/.test(auth) || !/^[0-9a-f]{64}$/.test(digest)) return false
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(auth.slice(7)))
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  return crypto.subtle.timingSafeEqual(encoder.encode(hex), encoder.encode(digest))
}

/** 首页每次读取当前版本。带版本号的资源可由浏览器长期缓存。 */
async function serve(request, bucket, key) {
  const head = request.method === 'HEAD'
  const object = head ? await bucket.head(key) : await bucket.get(key)
  if (!object) return new Response(null, { status: 404 })
  const headers = new Headers({
    'Content-Type': types[key.split('.').at(-1)],
    'Cache-Control': key === 'index.html' ? 'no-store' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'X-Game-Revision': object.customMetadata.revision,
    'ETag': object.httpEtag,
  })
  // 构建时已经压缩模型。直接传输 R2 的数据流，避免在 Worker 中再次压缩。
  if (key.endsWith('.glb')) headers.set('Content-Encoding', 'gzip')
  return new Response(head ? null : object.body, { headers, encodeBody: 'manual' })
}

export default {
  /** 只开放游戏资源。发布流程最后写入首页来切换版本。 */
  async fetch(request, env) {
    const path = new URL(request.url).pathname.slice(1)
    const key = path || 'index.html'
    if (key !== 'index.html' && !assetPattern.test(key)) return new Response(null, { status: 404 })
    if (request.method === 'GET' || request.method === 'HEAD') return serve(request, env.GAME, key)
    if (request.method !== 'PUT' || !path) return new Response(null, { status: 405 })
    if (!await canPublish(request, env.PUBLISH_DIGEST)) return new Response(null, { status: 403 })
    const revision = request.headers.get('X-Game-Revision')
    if (!request.body || !revisionPattern.test(revision)) return new Response(null, { status: 400 })
    await env.GAME.put(key, request.body, { customMetadata: { revision } })
    return new Response(null, { status: 204 })
  },
}
