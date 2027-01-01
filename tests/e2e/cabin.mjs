import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import plan from '../../src/view/cabin.json' with { type: 'json' }
import { observeAudio } from './audio.mjs'

const expectedSounds = [
  'beans', 'boil', 'chop', 'cup', 'grind', 'handle', 'hearth', 'match', 'night',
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

/** 快进三分钟会一次提交两千帧。等显卡画完，再让浏览器检查按钮位置。 */
async function finishFrames(page) {
  await page.evaluate(async () => {
    const gl = document.querySelector('#cabin').getContext('webgl2')
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!fence) throw new Error('无法检查画面是否绘制完成')
    const start = performance.now()
    gl.flush()
    try {
      let status
      while ((status = gl.clientWaitSync(fence, 0, 0)) === gl.TIMEOUT_EXPIRED) {
        if (performance.now() - start > 60000) throw new Error('快进后等待显卡绘制超过一分钟')
        await new Promise(resolve => setTimeout(resolve, 16))
      }
      if (status === gl.WAIT_FAILED || gl.isContextLost()) throw new Error('快进后 WebGL 绘制失败')
    } finally {
      gl.deleteSync(fence)
    }
  })
}

/** 根据场景坐标计算键盘输入，从屏幕上的提示确认瞄准和操作。 */
function createPlayer(page) {
  let [x, y, z] = plan.cameras.entry.position
  let yaw = 0
  const target = plan.cameras.entry.target
  let pitch = Math.atan2(target[1] - y, z - target[2])
  let standingPosition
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

  /** 往门边退一步，在步子中间喝咖啡。 */
  async function drinkWhileWalking() {
    await look(0, 0)
    await page.keyboard.down('KeyS')
    try {
      await tick(.15)
      await page.keyboard.down('KeyF')
      await tick(.20)
      z += 1.72 * .35
    } finally {
      await page.keyboard.up('KeyS')
    }
    await look(.33, 0)
    await tick(.6)
    const bar = page.locator('#action-progress')
    assert.ok(await bar.isVisible() && await bar.evaluate(el => el.value > 0 && el.value < 1))
    await page.keyboard.up('KeyF')
    await tick(.15)
    assert.ok(!await bar.isVisible() && await page.locator('#drink').isVisible())
    await hold('KeyF', 6.7)
  }

  async function aim([targetX, targetY, targetZ]) {
    const distance = Math.hypot(targetX - x, targetZ - z)
    await look(Math.atan2(x - targetX, z - targetZ), Math.atan2(targetY - y, distance))
    await tick(0.18)
  }

  async function interact(name, expected, seconds = 0.12, point = plan.anchors[name]) {
    await aim(point)
    const hint = await page.locator('#action-text').innerText()
    assert.ok(await page.locator('#action').isVisible() && hint.includes(expected),
      `${name} 应显示“${expected}”，看到“${hint}”`)
    await hold('KeyE', seconds)
  }

  function useSeatCamera() {
    standingPosition = { x, y, z }
    const { position: [seatX, seatY, seatZ], target } = plan.cameras.seat
    x = seatX
    y = seatY
    z = seatZ
    yaw = Math.atan2(x - target[0], z - target[2])
    pitch = Math.atan2(target[1] - y, Math.hypot(x - target[0], z - target[2]))
  }

  /** 起身后恢复站姿坐标，沿用坐着时最后的朝向。 */
  function restoreStandingPosition() {
    x = standingPosition.x
    y = standingPosition.y
    z = standingPosition.z
  }

  return { tick, hold, look, walk, aim, drinkWhileWalking, interact, useSeatCamera, restoreStandingPosition }
}

/** 浏览器异步通知鼠标锁定变化。回放手动推进游戏帧，等待锁定时用定时器轮询。 */
async function checkLock(page, locked) {
  await page.waitForFunction(expected => {
    const canvas = document.querySelector('#cabin')
    return (document.pointerLockElement === canvas) === expected
      && (getComputedStyle(canvas).cursor === 'none') === expected
  }, locked, { polling: 50 })
}

/** 先用鼠标移开准星，再按反方向移回。检查左键松开和窗口失焦能否取消劈柴。 */
async function checkMouse(page, player, screenshot) {
  const progress = page.locator('#action-progress')
  await player.aim(plan.anchors.Chop)
  await checkLock(page, true)
  const action = page.locator('#action')
  assert.match(await action.innerText(), /劈柴/)
  await page.mouse.move(490, 120, { steps: 4 })
  await player.tick(0.12)
  assert.ok(!await action.isVisible() || !(await action.innerText()).includes('劈柴'), '松开鼠标时移动也能转头')
  await page.mouse.move(120, 120, { steps: 4 })
  await player.tick(0.12)
  assert.match(await action.innerText(), /劈柴/)
  await page.mouse.down()
  await player.tick(0.25)
  assert.ok(await progress.isVisible(), '按住左键可以操作准星下的物品')
  await page.mouse.up()
  await player.tick(0.12)
  assert.ok(!await progress.isVisible(), '松开左键取消劈柴')
  await page.keyboard.down('KeyE')
  try {
    await player.tick(0.45)
    assert.ok(await progress.isVisible(), '按住 E 时显示劈柴进度')
    await screenshot('chop')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await checkLock(page, false)
    assert.ok(await page.locator('#paused').isVisible(), '切出窗口时暂停并释放鼠标')
    await player.tick(1.5)
  } finally {
    await page.keyboard.up('KeyE')
  }
  await page.keyboard.press('Enter')
  await checkLock(page, true)
  await player.tick(0.12)
  assert.ok(!await progress.isVisible(), '失焦后收起劈柴进度')
  assert.match(await action.innerText(), /劈柴/)
}

/** 在一个交互过程中统计 WebGL 首次链接的程序数。 */
async function countProgramLinks(page) {
  await page.evaluate(() => {
    const gl = document.querySelector('#cabin').getContext('webgl2')
    const link = gl.linkProgram
    let count = 0
    gl.linkProgram = function (program) {
      count++
      link.call(this, program)
    }
    window.finishLinkCount = () => {
      gl.linkProgram = link
      return count
    }
  })
}

/** 从入口生火，并在同一局冲两杯咖啡。第一杯坐下后可以开关窗。 */
async function brewAndSit(page, player, screenshot) {
  const { tick, hold, look, walk, interact, useSeatCamera, restoreStandingPosition } = player
  const help = page.locator('#help')
  const quality = page.locator('#low-quality')
  const chop = [1.04, 1.46]
  const stove = [1.04, -0.17]
  const passage = [1.04, -1.04]
  const counter = [-1.78, -1.04]
  const sink = [-1.78, 0.30]

  await walk([0, 1.46], chop)
  await interact('Tinder', '桦皮')
  await interact('Matches', '火柴')
  for (let i = 0; i < 2; i++) {
    await walk(chop)
    if (i === 0) await checkMouse(page, player, screenshot)
    await interact('Chop', '劈柴', 1.65)
    assert.ok(!await page.locator('#intro').isVisible(), '劈好木柴后收起入口提示')
    await interact('Logs', '拿起劈好')
    await walk(stove)
    await interact('StoveInteraction', '放进炉膛', 0.55)
  }
  await interact('StoveInteraction', '引火物', 0.35)
  await countProgramLinks(page)
  await interact('StoveInteraction', '划火柴', 1.7)
  assert.equal(await page.evaluate(() => window.finishLinkCount()), 0, '首次点火应复用已加载的着色程序')
  await screenshot('fire')

  for (const cup of [1, 2]) {
    if (cup === 1) await walk(passage)
    await walk(counter)
    if (cup === 2) {
      await interact('Dripper', '把空杯放回手冲台', 0.8)
      await interact('KettleRest', '从手冲台提起水壶', 0.7)
    }
    await walk(sink)
    await interact('Sink', '给水壶装水', .48)
    if (cup === 1) {
      await tick(3.4)
      await page.keyboard.press('KeyR')
      await tick(.75)
      assert.match(await page.locator('#inspect-text').innerText(), /250 ml/)
      await screenshot('water')
      await page.keyboard.press('KeyR')
      await tick(.8)
      await interact('Drain', '倒掉壶里的水', 1.3, [-2.888, .80, .77])
      await screenshot('drain')
      await tick(3.1)
      await page.keyboard.press('KeyR')
      await tick(.75)
      assert.match(await page.locator('#inspect-text').innerText(), /空壶/)
      await page.keyboard.press('KeyR')
      await tick(.8)
      await interact('Sink', '给水壶装水', 1.9)
      await screenshot('fill')
    }
    await walk(counter, passage, stove)
    await interact('StoveTop', '把水壶放上炉顶', 1)
    await walk(passage, counter)
    await interact('Beans', '取一份咖啡豆')
    await interact('Grinder', '按住研磨', 6.4)
    await interact('Dripper', '把滤纸放入滤杯', 0.7)
    await interact('Dripper', '把咖啡粉倒入滤杯', 0.75)
    await tick(cup === 1 ? 35 : 45)
    await walk(passage, stove)
    await interact('StoveTop', '从炉顶提起水壶', 0.8)
    await walk(passage, counter, [-2.13, -0.82])
    await interact('Dripper', '注入少量热水闷蒸', 0.44)
    if (cup === 1) await screenshot('bloom')
    await tick(12)
    await interact('Dripper', '按住继续注水', 4)
    await interact('Dripper', '按住继续注水', 7)
    await interact('KettleRest', '把水壶放在手冲台', 0.7)
    const [cupX, cupY, cupZ] = plan.anchors.CupRest
    await interact('CupRest', '拿起咖啡', 0.85, [cupX + 0.065, cupY + 0.060, cupZ])

    assert.ok(await page.locator('#drink').isVisible(), '站着拿起咖啡就能喝')
    assert.ok(!await page.locator('#stand').isVisible())
    if (cup === 2) {
      await walk([-1.78, .99])
      await player.drinkWhileWalking()
      await tick(1)
      assert.ok(!await page.locator('#drink').isVisible(), '走动中喝完后收起饮用按钮')
      await interact('Bench', '坐在长椅上', 1.2, [-1.48, .48, 2.5])
      await screenshot('bench')
    } else {
      await walk(counter, [-0.38, -1.04])
      await interact('Seat', '坐在窗边', 2)
      assert.ok(await page.locator('#drink').isVisible(), '入座后可以喝咖啡')
      useSeatCamera()
      await screenshot('seat')
      await interact('SideTable', '把杯子放在边桌', 0.6)
      await screenshot('side-table-detail')
      await look(-0.55, -0.27)
      await tick(0.3)
      await screenshot('side-table')
      await interact('SideTable', '从边桌拿起杯子', 0.6)
      const angle = 65 * Math.PI / 180
      const openHandle = [
        -2.75 + 1.1 * Math.cos(angle) + 0.138 * Math.sin(angle),
        1.414,
        -2.947 - 1.1 * Math.sin(angle) + 0.138 * Math.cos(angle),
      ]
      const pane = [-2.38, 1.74, -2.92]
      await player.aim(pane)
      await countProgramLinks(page)
      await interact('WindowInteraction', '开窗', 4.5, pane)
      assert.equal(await page.evaluate(() => window.finishLinkCount()), 0, '首次开窗和落雪复用已加载的着色程序')
      await screenshot('snow')
      await interact('WindowInteraction', '关窗', 0.95, openHandle)
      await interact('WindowInteraction', '开窗', 1, [-1.73, .94, -2.92])
      await interact('WindowInteraction', '关窗', 1, pane)
      await look(-0.37, -0.13)
      await tick(0.5)
      await screenshot('coast')
      await tick(180)
      await finishFrames(page)
      assert.ok(await page.locator('#drink').isVisible(), '坐满三分钟后还能喝咖啡')
      await page.keyboard.down('KeyF')
      await tick(2.1)
      assert.match(await page.locator('#action-text').innerText(), /正在喝咖啡/)
      await screenshot('sip')
      await tick(4.7)
      await page.keyboard.up('KeyF')
      await tick(.65)
      assert.ok(!await page.locator('#drink').isVisible(), '喝完后收起喝咖啡按钮')
      await tick(1)
      await screenshot('empty-cup')
      await interact('SideTable', '把杯子放在边桌', .9)
      await interact('SideTable', '从边桌拿起杯子', .9)
      assert.ok(!await page.locator('#drink').isVisible(), '从边桌取回空杯后不能再喝')
    }

    assert.ok(await page.locator('#stand').isVisible(), '两处座位都可起身')
    await page.keyboard.press('KeyH')
    await quality.click()
    assert.equal(await quality.getAttribute('aria-pressed'), 'true')
    await quality.press('Space')
    assert.equal(await quality.getAttribute('aria-pressed'), 'false', '帮助打开时空格可激活已聚焦的按钮')
    if (cup === 1) await page.keyboard.press('KeyH')
    else await help.click()
    await checkLock(page, true)
    assert.ok(await page.locator('#stand').isVisible())
    await hold('Space', 0.4)
    assert.equal(await help.getAttribute('aria-expanded'), 'false', '收起帮助后按空格不会重新打开帮助')
    assert.equal(await quality.getAttribute('aria-pressed'), 'false', '收起帮助后按空格不会切换画质')
    assert.ok(!await page.locator('#stand').isVisible(), '收起帮助后按空格起身')
    if (cup === 1) restoreStandingPosition()
    console.log(`第 ${cup} 杯已经喝完并起身`)
  }
}

/** 在帮助里切换画质，并从 Canvas 核对绘制分辨率和显示尺寸。 */
async function checkQuality(page, tick, screenshot) {
  const canvas = page.locator('#cabin')
  const size = () => canvas.evaluate(element => ({
    width: element.width,
    height: element.height,
    clientWidth: element.clientWidth,
    clientHeight: element.clientHeight,
  }))
  const original = await size()
  const quality = page.getByRole('button', { name: '低画质' })
  await page.keyboard.press('KeyH')
  await checkLock(page, false)
  await screenshot('guide')
  assert.equal(await quality.getAttribute('aria-pressed'), 'false')
  await quality.press('Enter')
  assert.equal(await quality.getAttribute('aria-pressed'), 'true')
  const low = await size()
  assert.equal(low.width, Math.floor(original.width * 0.7))
  assert.equal(low.height, Math.floor(original.height * 0.7))
  assert.equal(low.clientWidth, original.clientWidth)
  assert.equal(low.clientHeight, original.clientHeight)
  await page.keyboard.press('KeyH')
  await tick(0.05)
  await screenshot('entry-low')
  await page.keyboard.press('KeyH')
  await quality.press('Enter')
  assert.equal(await quality.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(await size(), original)
  await page.keyboard.press('KeyH')
  await tick(0.05)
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
  const music = page.locator('#music')
  await page.locator('#effects-range').press('Home')
  await page.locator('#ambient-range').press('End')
  await page.locator('#music-range').press('ArrowLeft')
  assert.equal(await page.locator('#music-value').innerText(), '59%')
  await music.click()
  assert.equal(await music.getAttribute('aria-pressed'), 'false')
  const temperature = await page.locator('#degrees').innerText()
  await tick(5)
  assert.equal(await page.locator('#degrees').innerText(), temperature, '暂停时室温不变')
  await page.keyboard.press('Escape')
  assert.ok(!await page.locator('#paused').isVisible(), '再按 Esc 会回到木屋')
  await tick(.2)
  await page.waitForFunction(() => window.readTestAudio().musicGain < .005, undefined, { polling: 50 })
  assert.ok(await page.evaluate(() => window.readTestAudio().amplitude > .00001), '关闭配乐后能听到环境音')
  await page.keyboard.press('Escape')
  await music.click()
  await page.keyboard.press('Escape')
  await tick(.2)
  await page.waitForFunction(() => window.readTestAudio().musicGain > .15, undefined, { polling: 50 })
  const volumes = await page.evaluate(() => window.readTestAudio().volumes)
  for (const name of expectedSounds) {
    const expected = name === 'night.mp3' ? 59 / 60 : ['wind.mp3', 'hearth.mp3'].includes(name) ? 1.25 : 0
    assert.ok(Math.abs(volumes[name] - expected) < .0001, name)
  }
  assert.equal(await page.evaluate(() => window.readTestAudio().starts.filter(name => name === 'night.mp3').length), 1)
  await page.waitForFunction(() => window.readTestAudio().state === 'running', undefined, { polling: 50 })
}

/** 第一次开启声音时，音频等到退出暂停才开始播放。 */
async function checkPausedAudioStartup(page) {
  await page.keyboard.press('KeyM')
  await page.keyboard.press('KeyM')
  await page.waitForFunction(count => window.readTestAudio().files.length >= count,
    expectedSounds.length, { polling: 50 })
  const audio = await page.evaluate(() => window.readTestAudio())
  assert.equal(audio.state, 'suspended', '暂停时第一次开启音频会挂起播放')
  assert.deepEqual(audio.starts, [])
  await page.mouse.click(120, 120)
  await checkLock(page, true)
  await page.waitForFunction(() => window.readTestAudio().state === 'running', undefined, { polling: 50 })
}

/** 在窄窗口拒绝指针锁，检查免按键环顾以及触屏菜单。 */
async function checkNarrow(browser, url, output) {
  for (const hasTouch of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch })
    try {
      await installClock(page)
      await page.addInitScript(() => {
        HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('浏览器拒绝锁定鼠标'))
      })
      await page.goto(url)
      await page.locator('#entry').waitFor()
      const player = createPlayer(page)
      await player.tick(0.1)
      if (hasTouch) await page.touchscreen.tap(195, 200)
      else await page.mouse.click(20, 120)
      await player.tick(0.12)
      assert.ok(await page.locator('#playing').isVisible())
      assert.ok(!await page.evaluate(() => document.pointerLockElement))
      const path = output && join(output, hasTouch ? 'touch.jpg' : 'narrow.jpg')
      if (path) await page.screenshot({ path, quality: 95 })
      if (hasTouch) {
        assert.ok(!await page.locator('#message').isVisible(), '触屏进入时跳过锁定请求')
        assert.ok(await page.locator('#joystick').isVisible())
        await page.locator('#pause').tap()
        await page.locator('#help').tap()
        assert.ok(await page.locator('#tips .touch').isVisible())
        await page.locator('#resume').tap()
        assert.ok(await page.locator('#playing').isVisible())
      } else {
        assert.match(await page.locator('#message').innerText(), /方向键/)
        await player.walk([0, 1.46], [1.04, 1.46])
        await player.aim(plan.anchors.Chop)
        const action = page.locator('#action')
        assert.match(await action.innerText(), /劈柴/)
        await page.mouse.move(380, 120, { steps: 3 })
        await player.tick(0.12)
        assert.ok(!await action.isVisible() || !(await action.innerText()).includes('劈柴'), '窗口内移动鼠标可以转头')
        await page.mouse.move(20, 120, { steps: 3 })
        await player.tick(0.12)
        assert.match(await action.innerText(), /劈柴/)
        await page.mouse.down()
        await player.tick(0.3)
        assert.ok(await page.locator('#action-progress').isVisible(), '锁定失败时左键也对准屏幕中心')
        await page.mouse.up()
        await player.tick(0.12)
        assert.ok(!await page.locator('#action-progress').isVisible())
        await player.walk([0, 1.46])
      }
      // 劈完柴会永久收起入门提示，提前入座才能检查两行提示是否重叠。
      await player.aim([-1.32, .48, 2.46])
      if (hasTouch) await page.touchscreen.tap(195, 390)
      else await page.keyboard.press('KeyE')
      await player.tick(.2)
      assert.ok(await page.locator('#stand').isVisible(), '坐在长椅上显示起身操作')
      assert.ok(!await page.locator('#intro').isVisible(), '入门提示让出起身操作的位置')
      if (hasTouch) await page.locator('#stand').tap()
      else await page.keyboard.press('Space')
      await player.tick(.2)
      assert.ok(!await page.locator('#stand').isVisible())
      if (hasTouch) {
        const stick = page.locator('#joystick')
        assert.ok(await stick.isVisible())
        const bounds = await stick.boundingBox()
        const x = bounds.x + bounds.width / 2
        const y = bounds.y + bounds.height / 2
        const cdp = await page.context().newCDPSession(page)
        const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
        const thumb = { id: 1, x, y: y - 83 }
        await touch('touchStart', { id: 1, x, y })
        await touch('touchMove', thumb)
        await player.tick(.45)
        assert.ok(await stick.evaluate(el => el.classList.contains('active')), '拖出外圈时摇杆仍能移动')
        await touch('touchStart', thumb, { id: 2, x: 300, y: 350 })
        await touch('touchMove', thumb, { id: 2, x: 261, y: 345 })
        await player.tick(.3)
        await touch('touchCancel')
        assert.ok(await stick.evaluate(el => !el.classList.contains('active')), '系统取消手势后摇杆回中')
        await cdp.detach()
      }
    } finally {
      await page.close()
    }
  }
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
    const output = process.env.CABIN_SCREENSHOTS
    if (output) await mkdir(output, { recursive: true })
    const screenshot = async (name) => output && page.screenshot({
      path: join(output, name + '.jpg'), type: 'jpeg', quality: 95,
    })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('requestfailed', request => errors.push(request.url()))
    page.on('response', response => {
      if (response.status() >= 400) errors.push(`HTTP ${response.status()} ${response.url()}`)
    })
    try {
      await installClock(page)
      await observeAudio(page)
      const url = `http://127.0.0.1:${port}/`
      await page.goto(url)
      await page.locator('#hud').waitFor({ state: 'visible' })
      const player = createPlayer(page)
      await player.tick(0.12)
      await checkLock(page, false)
      await screenshot('welcome')
      await checkPausedAudioStartup(page)
      await player.tick(0.12)
      assert.match(await page.locator('#intro').innerText(), /向右转找劈柴墩/)
      await screenshot('entry')
      await page.evaluate(() => document.exitPointerLock())
      await checkLock(page, false)
      await page.locator('#paused').waitFor({ state: 'visible' })
      await screenshot('menu')
      await page.locator('#sound').hover()
      assert.equal(await page.evaluate(() => document.activeElement.id), 'sound')
      await page.keyboard.press('ArrowUp')
      assert.equal(await page.evaluate(() => document.activeElement.id), 'help')
      const highlighted = await page.locator('#paused nav button').evaluateAll(buttons =>
        buttons.filter(button => getComputedStyle(button, '::before').opacity === '1').map(button => button.id))
      assert.deepEqual(highlighted, ['help'], '方向键移动后只有当前选项的菱形高亮')
      await page.keyboard.press('ArrowUp')
      await page.mouse.move(120, 120)
      await page.keyboard.press('Enter')
      await checkLock(page, true)
      await checkQuality(page, player.tick, screenshot)
      await brewAndSit(page, player, screenshot)
      await checkAudio(page, player.tick)
      await checkNarrow(browser, url, output)
      assert.deepEqual(errors, [])
      console.log('同一局完成两杯手冲。已检查鼠标环顾、暂停菜单、画质切换、14 种音效、背景音乐和模拟触屏。')
    } catch (error) {
      if (errors.length) console.error(errors)
      await screenshot('failed').catch(() => {})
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
