import { execFileSync } from 'node:child_process'
import { relative, join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'

const site = 'https://fire-game.qq383904425.workers.dev'
const revision = process.env.GITHUB_SHA
const token = process.env.FIRE_GAME_DEPLOY_TOKEN
const model = 'cabin/cabin.glb'

/** 只向游戏的固定地址发送发布密钥。模型使用构建生成的压缩副本。 */
async function upload(path, file) {
  const response = await fetch(site + path, {
    method: 'PUT',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, 'X-Game-Revision': revision },
    body: await readFile('dist/' + file),
  })
  if (response.status !== 204) throw new Error(`上传 ${file} 失败，服务返回 ${response.status}`)
}

/** 从玩家使用的地址读取文件，按解压后的内容逐字节比对。 */
async function verify(path, file) {
  const response = await fetch(site + path, { redirect: 'error' })
  const expected = await readFile('dist/' + file)
  if (!response.ok || !expected.equals(Buffer.from(await response.arrayBuffer()))) {
    throw new Error(`线上文件 ${file} 与构建结果不同，请检查上传记录`)
  }
  return response.headers.get('X-Game-Revision')
}

/** 先检查所有资源，再切换首页。重新运行旧任务时只允许发布当前 main。 */
async function publish() {
  if (!token || !/^[a-f0-9]{40}$/.test(revision)) throw new Error('请在 main 的发布任务中配置密钥和提交号')
  const tree = execFileSync('git', ['rev-parse', 'HEAD:public'], { encoding: 'utf8' }).trim()
  const base = '/v/' + tree + '/'
  const html = await readFile('dist/index.html', 'utf8')
  if (!html.includes(base + 'assets/')) throw new Error('请使用当前 public 目录的版本号构建游戏')

  const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile())
    .map(entry => relative('dist', join(entry.parentPath, entry.name)))
    .filter(file => file !== 'index.html' && file !== model + '.gz')
  for (const file of files) {
    const path = base + file
    if (file !== model || !(await fetch(site + path, { method: 'HEAD', redirect: 'error' })).ok) {
      await upload(path, file === model ? model + '.gz' : file)
    }
    await verify(path, file)
  }
  console.log(`已核对 ${files.length} 个文件`)
  const latest = execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { encoding: 'utf8' })
  if (latest.split('\t')[0] !== revision) throw new Error('main 已更新，请查看最新提交的发布任务')
  await upload('/index.html', 'index.html')
  if (await verify('/', 'index.html') !== revision) throw new Error('首页提交号与发布任务不同，请核对最新发布记录')
  console.log('已发布', revision, site)
}

await publish()
