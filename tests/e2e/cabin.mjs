import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import plan from '../../src/view/cabin.json' with { type: 'json' }
import { observeAudio } from './audio.mjs'

const expectedSounds = [
  'beans', 'boil', 'chop', 'cup', 'grind', 'handle', 'hearth', 'match',
  'pour', 'sip', 'step', 'step2', 'wind', 'wood',
].map(name => name + '.mp3').sort()

/** 将浏览器帧切成至多 90 毫秒的小步，让移动和等待可以重放。 */
async function installClock(page) {
  await page.addInitScript(() => {
    const pending = new Map()
    let sequence = 0
    let time
    window.requestAnimationFrame = (callback) => {
      pending.set(++sequence, callback)
      return sequence
    }
    window.cancelAnimationFrame = (id) => pending.delete(id)
    window.advanceTestClock = (ms) => {
      time ??= performance.now()
      const steps = Math.max(1, Math.ceil(ms / 90))
      for (let i = 0; i < steps; i++) {
        time += ms / steps
        const callbacks = [...pending.values()]
        pending.clear()
        for (const callback of callbacks) callback(time)
      }
    }
  })
}

/** 根据场景坐标计算键盘输入，从屏幕上的提示确认瞄准和操作。 */
function createPlayer(page) {
  let [x, y, z] = plan.cameras.entry.position
  let yaw = 0
  let pitch = Math.atan2(1.31 - y, 5.52)
  const tick = (seconds) => page.evaluate(ms => window.advanceTestClock(ms), seconds * 1000)

  async function hold(key, seconds) {
    await page.keyboard.down(key)
    try {
      await tick(seconds)
    } finally {
      await page.keyboard.up(key)
    }
  }

  async function look(nextYaw, nextPitch) {
    const delta = nextYaw - yaw
    const horizontal = Math.atan2(Math.sin(delta), Math.cos(delta))
    const vertical = nextPitch - pitch
    if (Math.abs(horizontal) > 1e-6) {
      await hold(horizontal < 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(horizontal) / 1.47)
    }
    if (Math.abs(vertical) > 1e-6) {
      await hold(vertical < 0 ? 'ArrowDown' : 'ArrowUp', Math.abs(vertical) / 1.14)
    }
    yaw = nextYaw
    pitch = nextPitch
  }

  async function walk(...waypoints) {
    for (const [nextX, nextZ] of waypoints) {
      await look(0, 0)
      if (Math.abs(nextX - x) > 1e-6) {
        await hold(nextX > x ? 'KeyD' : 'KeyA', Math.abs(nextX - x) / 1.72)
      }
      if (Math.abs(nextZ - z) > 1e-6) {
        await hold(nextZ > z ? 'KeyS' : 'KeyW', Math.abs(nextZ - z) / 1.72)
      }
      x = nextX
      z = nextZ
    }
  }

  async function interact(name, expected, seconds = 0.12, point = plan.anchors[name]) {
    const [targetX, targetY, targetZ] = point
    const distance = Math.hypot(targetX - x, targetZ - z)
    await look(Math.atan2(x - targetX, z - targetZ), Math.atan2(targetY - y, distance))
    await tick(0.18)
    const hint = await page.locator('#action-text').innerText()
    assert.ok(await page.locator('#action').isVisible() && hint.includes(expected),
      `${name} 应显示“${expected}”，看到“${hint}”`)
    await hold('KeyE', seconds)
  }

  function useSeatCamera() {
    const { position: [seatX, seatY, seatZ], target } = plan.cameras.seat
    x = seatX
    y = seatY
    z = seatZ
    yaw = Math.atan2(x - target[0], z - target[2])
    pitch = Math.atan2(target[1] - y, Math.hypot(x - target[0], z - target[2]))
  }

  return { tick, hold, walk, interact, useSeatCamera }
}

/** 从入口完成一杯手冲，再坐下开关窗、喝咖啡和起身。 */
async function brewAndSit(page) {
  const { tick, hold, walk, interact, useSeatCamera } = createPlayer(page)
  const chop = [1.04, 1.46]
  const stove = [1.04, -0.17]
  const passage = [1.04, -1.04]
  const counter = [-1.78, -1.04]
  const sink = [-1.78, 0.30]

  await tick(0.12)
  await walk([0, 1.46], chop)
  await interact('Tinder', '桦皮')
  await interact('Matches', '火柴')
  for (let i = 0; i < 2; i++) {
    await walk(chop)
    await interact('Chop', '劈柴', 1.65)
    await interact('Logs', '拿起劈好')
    await walk(stove)
    await interact('StoveInteraction', '放进炉膛', 0.55)
  }
  await interact('StoveInteraction', '引火物', 0.35)
  await interact('StoveInteraction', '划火柴', 1.7)

  await walk(passage, counter, sink)
  await interact('Sink', '装水', 0.48)
  await walk(counter, passage, stove)
  await interact('StoveTop', '放上炉顶', 1)
  await walk(passage, counter)
  await interact('Beans', '豆')
  await interact('Grinder', '研磨', 6.4)
  await interact('Dripper', '滤纸', 0.7)
  await interact('Dripper', '咖啡粉', 0.75)
  await tick(35)
  await walk(passage, stove)
  await interact('StoveTop', '提起水壶', 0.8)
  await walk(passage, counter, [-2.13, -0.82])
  await interact('Dripper', '闷蒸', 0.44)
  await tick(12)
  await interact('Dripper', '注水', 4)
  await interact('Dripper', '注水', 7)
  await interact('KettleRest', '把水壶放', 0.7)
  await interact('CupRest', '拿起咖啡', 0.85, [-2.675, 0.990, -0.64])

  await walk(counter, [-0.38, -1.04])
  await interact('Seat', '坐在窗边', 2)
  assert.ok(await page.locator('#drink').isVisible(), '端着咖啡入座后可以喝咖啡')
  useSeatCamera()
  const angle = 65 * Math.PI / 180
  const openHandle = [
    -2.75 + 1.1 * Math.cos(angle) + 0.138 * Math.sin(angle),
    1.414,
    -2.947 - 1.1 * Math.sin(angle) + 0.138 * Math.cos(angle),
  ]
  await interact('WindowInteraction', '开窗', 1.18)
  await interact('WindowInteraction', '关窗', 0.95, openHandle)
  await hold('KeyF', 1.2)
  assert.ok(!await page.locator('#drink').isVisible(), '喝完后收起喝咖啡按钮')
  assert.ok(await page.locator('#stand').isVisible(), '喝完后仍可起身')
  await hold('Space', 0.4)
  assert.ok(!await page.locator('#stand').isVisible(), '起身后收起坐姿操作')
  return tick
}

/** 等待音频输出跟上静音和暂停操作。 */
async function checkAudio(page, tick) {
  const audio = await page.evaluate(() => window.readTestAudio())
  assert.deepEqual(audio.files.sort(), expectedSounds)
  assert.deepEqual([...new Set(audio.starts)].sort(), expectedSounds)
  await page.keyboard.press('KeyM')
  await page.waitForFunction(() => window.readTestAudio().amplitude < 0.00001, undefined, { polling: 50 })
  await page.keyboard.press('KeyM')
  await page.waitForFunction(() => window.readTestAudio().amplitude > 0.00001, undefined, { polling: 50 })
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#paused').isVisible(), '按 Esc 会显示暂停画面')
  await page.waitForFunction(() => window.readTestAudio().state === 'suspended', undefined, { polling: 50 })
  const temperature = await page.locator('#degrees').innerText()
  await tick(5)
  assert.equal(await page.locator('#degrees').innerText(), temperature, '暂停时室温不变')
  await page.keyboard.press('Escape')
  assert.ok(!await page.locator('#paused').isVisible(), '再按 Esc 会回到木屋')
  await page.waitForFunction(() => window.readTestAudio().state === 'running', undefined, { polling: 50 })
}

/** 在随机的本地端口启动生产预览并运行完整回放。 */
async function run() {
  const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: true } })
  let browser
  try {
    const { port } = server.httpServer.address()
    browser = await chromium.launch({
      ...(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : { channel: 'chrome' }),
      headless: true,
      args: ['--enable-gpu'],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
    page.setDefaultTimeout(15000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('requestfailed', request => errors.push(request.url()))
    try {
      await installClock(page)
      await observeAudio(page)
      await page.goto(`http://127.0.0.1:${port}/`)
      await page.locator('#hud').waitFor({ state: 'visible' })
      await page.keyboard.press('KeyH')
      await page.waitForFunction(count => window.readTestAudio().files.length >= count,
        expectedSounds.length, { polling: 50 })
      await page.keyboard.press('KeyH')
      const tick = await brewAndSit(page)
      await checkAudio(page, tick)
      assert.deepEqual(errors, [])
      console.log('完成手冲、坐下开关窗、喝完起身。14 种音效均播放，静音和暂停可恢复。')
    } catch (error) {
      if (errors.length) console.error(errors)
      throw error
    }
  } finally {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  }
}

await run()
