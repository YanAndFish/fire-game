import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, PerspectiveCamera, Ray, Vector3 } from 'three'
import { createAimPicker, type AimTarget } from '../src/player/aim.ts'
import { stickMotion } from '../src/player/joystick.ts'
import { createPlayerCamera } from '../src/player/camera.ts'
import { getCabinFeedback, STEP_SECONDS, type SimulationEvent } from '../src/simulation/index.ts'
import { hearthActions, type ActionTarget } from '../src/world/actions.ts'
import { PLAYER_RADIUS, readColliders, walk } from '../src/world/collision.ts'
import { createHearthTargets } from '../src/world/hearth.ts'
import plan from '../src/view/cabin.json' with { type: 'json' }
import { createCabinSession } from '../src/world/session.ts'

const wall = { name: 'Wall', min: [-3, 0, -0.2], max: [3, 3, 0] }

/** 构造从玩家眼睛指向操作点的射线。 */
function lookAt(eye: Vector3, target: Vector3) {
  return new Ray(eye, target.clone().sub(eye).normalize())
}

test('长距离行走会在距离墙面一个玩家半径的位置停下', () => {
  const camera = new Vector3(0, 1.53, 1)
  const colliders = readColliders([wall])
  walk(camera, new Vector3(0, 0, -4), colliders)
  assert.ok(Math.abs(camera.z - PLAYER_RADIUS) < 1e-8)
})

test('斜着走向墙面时可以沿墙边移动', () => {
  const camera = new Vector3(0, 1.53, PLAYER_RADIUS)
  const colliders = readColliders([wall])
  const distance = walk(camera, new Vector3(1, 0, -1), colliders)
  assert.equal(camera.x, 1)
  assert.equal(camera.z, PLAYER_RADIUS)
  assert.equal(distance, 1)
})

test('玩家的圆形占地可以绕过木墩的边角', () => {
  const camera = new Vector3(-1, 1.53, -0.17)
  const block = { name: 'Block', min: [0, 0, 0], max: [1, 0.9, 1] }
  const colliders = readColliders([block])
  walk(camera, new Vector3(2, 0, 0), colliders)
  assert.ok(camera.x > -PLAYER_RADIUS)
  assert.ok(Math.abs(Math.hypot(camera.x, camera.z) - PLAYER_RADIUS) < 1e-8)
})

test('面向右侧时往前走会朝右侧移动', () => {
  const camera = new PerspectiveCamera()
  const player = createPlayerCamera(camera, [])
  player.look(Math.PI / 0.006, 0)
  player.move(0, 1, 0.25)
  assert.ok(camera.position.x > 0.4)
  assert.ok(Math.abs(camera.position.z) < 1e-8)
})

test('斜向和直向行走在同一段时间内移动同样远', () => {
  const camera = new PerspectiveCamera()
  const player = createPlayerCamera(camera, [])
  const forward = player.move(0, 1, 0.25)
  const diagonal = player.move(1, 1, 0.25)
  assert.ok(Math.abs(forward - diagonal) < 1e-8)
})

test('即使目标在操作距离内，隔墙也选不中', () => {
  const eye = new Vector3(0.15, 1.53, 0.7)
  const target = { id: 'fire', position: new Vector3(0.15, 1, -0.5), radius: 0.17 }
  const ray = lookAt(eye, target.position)
  assert.equal(createAimPicker([])(ray, [target])?.id, 'fire')
  assert.equal(createAimPicker(readColliders([wall]))(ray, [target]), null)
})

test('视线正对两米外的物品时需走近才能操作', () => {
  const target = { id: 'wood', position: new Vector3(0, 1, 0), radius: 0.18 }
  const pick = createAimPicker([])
  assert.equal(pick(lookAt(new Vector3(0, 1, 2), target.position), [target]), null)
  assert.equal(pick(lookAt(new Vector3(0, 1, 1.8), target.position), [target])?.id, 'wood')
})

test('比起炉顶，更正对炉门时选中炉门', () => {
  const door = { id: 'door', position: new Vector3(0, 0.8, 0), radius: 0.28 }
  const top = { id: 'top', position: new Vector3(0, 0.99, 0), radius: 0.28 }
  const ray = lookAt(new Vector3(0, 1.53, 1), door.position)
  assert.equal(createAimPicker([])(ray, [top, door])?.id, 'door')
})

test('从炉前可以选中炉门，在炉后则无法操作', () => {
  const door: AimTarget = {
    id: 'door',
    position: new Vector3(0, 0.73, 0),
    radius: 0.2,
    host: 'Stove',
    normal: new Vector3(0, 0, 1),
  }
  const pick = createAimPicker(readColliders([{ ...wall, name: 'Stove' }]))
  assert.equal(pick(lookAt(new Vector3(0, 1.53, 1), door.position), [door])?.id, 'door')
  assert.equal(pick(lookAt(new Vector3(0, 1.53, -1), door.position), [door]), null)
})

const chop = { target: 'Chop', action: 'chop' } as const

test('劈柴时移开瞄准点会取消劈柴', () => {
  const session = createCabinSession(() => {})
  session.press(chop, 'keyboard')
  session.advance(0.1, chop)
  assert.ok(getCabinFeedback(session.state).holdProgress! > 0)
  session.advance(0.05, null)
  assert.equal(session.state.holding, null)
  for (let i = 0; i < 40; i++) session.advance(0.05, chop)
  assert.equal(session.state.wood, 'none')
})

test('鼠标松开时不会中断键盘发起的劈柴', () => {
  const session = createCabinSession(() => {})
  session.press(chop, 'keyboard')
  session.release('pointer')
  for (let i = 0; i < 30; i++) session.advance(STEP_SECONDS, chop)
  assert.equal(session.state.wood, 'split')
})

test('暂停会清空不足一个模拟步的帧时间', () => {
  const session = createCabinSession(() => {})
  session.advance(0.04, null)
  session.setPaused(true)
  session.advance(2, null)
  session.setPaused(false)
  session.advance(0.02, null)
  assert.equal(session.state.ticks, 0)
  session.advance(0.03, null)
  assert.equal(session.state.ticks, 1)
})

test('开窗吹灭小火后可以用余柴重新点燃', () => {
  const events: SimulationEvent[] = []
  const session = createCabinSession((event) => events.push(event))
  const targets: ActionTarget[] = Object.entries(hearthActions).map(([id, action], index) => ({
    id, action, position: new Vector3(index * 2, 1, 0), radius: 0.2,
  }))
  const pick = createAimPicker([])

  /** 从目标正前方操作，然后松手。 */
  function interact(id: string, seconds = 0) {
    const intended = targets.find((target) => target.id === id)!
    const near = intended.position.clone().add(new Vector3(0, 0.4, 1))
    const target = pick(lookAt(near, intended.position), targets)!
    const selection = { target: target.id, action: target.action(session.state)! }
    session.press(selection, 'keyboard')
    for (let elapsed = 0; elapsed < seconds; elapsed += STEP_SECONDS) session.advance(STEP_SECONDS, selection)
    session.release('keyboard')
  }

  /** 等待指定时间，让温度和柴火按模拟规则变化。 */
  function wait(seconds: number) {
    for (let ticks = 0; ticks < seconds / STEP_SECONDS; ticks++) session.advance(STEP_SECONDS, null)
  }

  for (let log = 1; log <= 3; log++) {
    interact('Chop', 1.5)
    interact('Logs')
    interact('StoveInteraction')
    assert.equal(session.state.stove.logs, log)
  }
  interact('StoveInteraction')
  assert.equal(session.state.stove.phase, 'out')
  assert.ok(events.some((event) => event.type === 'blocked' && event.action === 'add-tinder'))

  interact('Tinder')
  interact('Matches')
  interact('StoveInteraction')
  interact('StoveInteraction')
  wait(140)
  const hot = session.state.roomC
  assert.ok(hot >= 27)

  interact('WindowInteraction')
  wait(22)
  assert.ok(session.state.roomC < hot - 4)
  interact('WindowInteraction')

  wait(380)
  assert.equal(session.state.stove.logs, 1)
  interact('WindowInteraction')
  wait(54)
  assert.ok(events.some((event) => event.type === 'fire-out' && event.reason === 'wind'))
  assert.equal(session.state.stove.logs, 1)

  interact('StoveInteraction')
  interact('StoveInteraction')
  assert.equal(session.state.stove.phase, 'primed')
  interact('WindowInteraction')
  interact('StoveInteraction')
  assert.equal(session.state.stove.phase, 'lit')
})

test('查看水壶结束后恢复之前的朝向', () => {
  const camera = new PerspectiveCamera()
  const player = createPlayerCamera(camera, [])
  player.look(250, -78)
  const before = camera.quaternion.clone()
  for (let i = 0; i < 30; i++) player.inspect(true, .03)
  assert.ok(camera.rotation.x < -1)
  for (let i = 0; i < 30; i++) player.inspect(false, .03)
  assert.ok(before.angleTo(camera.quaternion) < .00001)
})

test('开关窗可瞄准窗格的四角，射线错开窗框时选不中', () => {
  const model = new Group()
  for (const name of ['WindowSash', 'Stove', 'Cabin_Pine']) {
    const node = new Group()
    node.name = name
    model.add(node)
  }
  const sash = model.getObjectByName('WindowSash')!
  sash.position.set(-2.75, .721, -2.947)
  const hearth = createHearthTargets({ model })
  const windows = hearth.targets.filter(target => target.host === 'FrontWall')
  const pick = createAimPicker(readColliders(plan.colliders))
  const eye = new Vector3(-2.05, 1.53, -1.78)
  for (const angle of [0, 65]) {
    sash.rotation.y = angle * Math.PI / 180
    hearth.update()
    for (const x of [-2.65, -1.65]) {
      for (const y of [.84, 1.88]) {
        assert.ok(pick(lookAt(eye, new Vector3(x, y, -2.9)), windows))
      }
    }
    assert.equal(pick(lookAt(eye, new Vector3(-1.09, 1.38, -2.9)), windows), null)
    assert.equal(pick(lookAt(eye, new Vector3(-2.18, 2.18, -2.9)), windows), null)
    const side = new Vector3(-.65, 1.53, -2.55)
    assert.equal(pick(lookAt(side, new Vector3(-1.55, .84, -2.92)), windows), null)
  }
})

test('轻推摇杆时按幅度慢走，斜向推到外圈时限制在步行速度', () => {
  const player = createPlayerCamera(new PerspectiveCamera(), [])
  const center = stickMotion(2, 3, 40)
  assert.equal(player.move(center.sideways, center.forward, .25), 0)
  const halfway = stickMotion(0, -22.4, 40)
  const half = player.move(halfway.sideways, halfway.forward, .25)
  const diagonal = stickMotion(-180, 270, 40)
  assert.ok(diagonal.sideways < 0 && diagonal.forward < 0)
  const full = player.move(diagonal.sideways, diagonal.forward, .25)
  assert.ok(Math.abs(half / full - .5) < .0001)
  assert.ok(Math.abs(full - .43) < .0001)
})
