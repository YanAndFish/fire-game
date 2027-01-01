import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Ray, Vector3 } from 'three'
import { createCoffeeTargets } from '../src/coffee/actions.ts'
import { coffeeSuggestion } from '../src/coffee/game.ts'
import { createCoffeeSound } from '../src/coffee/sound.ts'
import { createAimPicker } from '../src/player/aim.ts'
import { createSeating, quickActions, SEAT_COLLIDER } from '../src/seating/seat.ts'
import { createSimulation, dispatchAction, STEP_SECONDS } from '../src/simulation/index.ts'
import plan from '../src/view/cabin.json' with { type: 'json' }
import { hearthActions, type ActionSelection, type ActionTarget } from '../src/world/actions.ts'
import { readColliders } from '../src/world/collision.ts'
import { createCabinSession } from '../src/world/session.ts'
import type { CabinView } from '../src/view/cabin.ts'

/** 返回从眼睛指向指定物件的瞄准射线。 */
function aim(eye: Vector3, point: Vector3) {
  return new Ray(eye, point.clone().sub(eye).normalize())
}

/** 根据名称找到场景目标。 */
function named(targets: readonly ActionTarget[], id: string) {
  const target = targets.find((target) => target.id === id)
  assert.ok(target, id)
  return target
}

/** 在相机测试中使用与场景相同的机位清单。 */
function testView(camera: PerspectiveCamera): Pick<CabinView, 'camera' | 'frame'> {
  return {
    camera,
    frame(name) {
      const { position, target, fov } = plan.cameras[name]
      camera.position.fromArray(position)
      camera.lookAt(target[0], target[1], target[2])
      camera.fov = fov
      camera.updateProjectionMatrix()
    },
  }
}

test('从手冲台通道可以分别瞄准陶杯和滤杯', () => {
  const targets = createCoffeeTargets()
  const pick = createAimPicker(readColliders(plan.colliders))
  const eye = new Vector3(-1.78, 1.53, -0.48)
  const cup = new Vector3(-2.68, 1.00, -0.63)
  const dripper = new Vector3(-2.70, 1.14, -0.65)
  assert.equal(pick(aim(eye, cup), targets)?.id, 'CupRest')
  assert.equal(pick(aim(eye, dripper), targets)?.id, 'Dripper')
})

test('坐下时可以操作完全打开的窗栓', () => {
  const camera = new PerspectiveCamera(54, 16 / 9)
  const standing = new Vector3(-0.4, 1.53, 1.11)
  camera.position.copy(standing)
  const table = named(createCoffeeTargets(), 'SideTable')
  const window: ActionTarget = {
    id: 'WindowInteraction', position: new Vector3().fromArray(plan.anchors.WindowInteraction),
    radius: 0.23, host: 'FrontWall', action: hearthActions.WindowInteraction,
  }
  const pick = createAimPicker(readColliders(plan.colliders))
  const seating = createSeating(testView(camera), [window], table)
  seating.setSeat('chair')

  const hinge = new Vector3(-2.75, 0.721, -2.947)
  window.position.set(1.10, 0.693, 0.138)
    .applyAxisAngle(new Vector3(0, 1, 0), 65 * Math.PI / 180).add(hinge)
  const ray = aim(camera.position, window.position)
  assert.equal(pick(ray, [window], SEAT_COLLIDER), null)
  assert.equal(pick(ray, seating.seatedTargets, SEAT_COLLIDER)?.id, window.id)
  assert.equal(pick(aim(camera.position, table.position), seating.seatedTargets, SEAT_COLLIDER)?.id, table.id)

  seating.setSeat(null)
  assert.ok(camera.position.equals(standing))
  assert.equal(camera.fov, 54)
})

test('从椅子起身时回到入座前的位置并保持视线朝向', () => {
  const camera = new PerspectiveCamera(54, 16 / 9)
  const standing = new Vector3(0.4, 1.53, 1.15)
  camera.position.copy(standing)
  const targets = createCoffeeTargets()
  const seating = createSeating(testView(camera), [], named(targets, 'SideTable'))
  seating.setSeat('chair')
  assert.deepEqual(camera.position.toArray(), plan.cameras.seat.position)
  camera.lookAt(0.458, 0.55, -0.235)
  const direction = camera.getWorldDirection(new Vector3())
  seating.setSeat(null)
  assert.ok(camera.position.equals(standing))
  assert.ok(direction.distanceTo(camera.getWorldDirection(new Vector3())) < 1e-8)
})

test('两杯咖啡可以分别先磨豆和先烧水完成', () => {
  const session = createCabinSession(() => {})
  const targets = createCoffeeTargets()

  /** 按模拟时钟推进指定时长，沿用玩家当前瞄准的目标。 */
  function wait(seconds: number, selection: ActionSelection | null = null) {
    for (let tick = 0; tick < Math.round(seconds / STEP_SECONDS); tick++) {
      session.advance(STEP_SECONDS, selection)
    }
  }

  /** 使用会话按下已选择的动作，等到松手。 */
  function press(selection: ActionSelection, seconds = 0) {
    session.press(selection, 'keyboard')
    wait(seconds, selection)
    session.release('keyboard')
  }

  /** 读取该器具在当前状态下的动作。 */
  function interact(id: string, seconds = 0) {
    const action = named(targets, id).action(session.state)
    assert.ok(action)
    press({ target: id, action }, seconds)
  }

  /** 在滤杯中备齐粉和纸。 */
  function prepare() {
    interact('Beans')
    interact('Grinder', 6)
    interact('Dripper')
    interact('Dripper')
    assert.equal(session.state.brew.dose, 'in-filter')
  }

  /** 从热水上炉开始冲泡，第一杯中途回炉加热。 */
  function brew(reheat: boolean) {
    interact('StoveTop')
    interact('Dripper')
    wait(12)
    if (reheat) {
      interact('Dripper', 3)
      assert.equal(session.state.brew.pouredMl, 100)
      wait(100)
      assert.ok(session.state.kettle.waterC < 85)
      interact('StoveTop')
      wait(12)
      interact('StoveTop')
    }
    interact('Dripper', 10.5)
    interact('KettleRest')
    interact('CupRest')
    assert.equal(session.state.brew.cup, 'hand')
    interact('Seat')
    assert.equal(session.state.seat, 'chair')
  }

  for (let i = 0; i < 2; i++) {
    press({ target: 'Chop', action: 'chop' }, 1.5)
    press({ target: 'Logs', action: 'take-wood' })
    press({ target: 'StoveInteraction', action: 'add-wood' })
  }
  press({ target: 'Tinder', action: 'take-tinder' })
  press({ target: 'Matches', action: 'take-matches' })
  press({ target: 'Tinder', action: 'add-tinder' })
  press({ target: 'Matches', action: 'ignite' })

  prepare()
  interact('Sink')
  interact('StoveTop')
  wait(60)
  brew(true)
  interact('SideTable')
  assert.equal(session.state.brew.cup, 'side-table')
  const ticksBeforePause = session.state.ticks
  session.setPaused(true)
  wait(180)
  session.setPaused(false)
  assert.equal(session.state.ticks, ticksBeforePause)
  wait(180)
  interact('SideTable')
  press(quickActions.drink, 6.7)
  assert.equal(session.state.brew.cup, 'hand')
  assert.equal(session.state.brew.pouredMl, 0)
  interact('SideTable')
  assert.equal(session.state.brew.cup, 'side-table')
  interact('SideTable')
  press(quickActions.stand)
  interact('CupRest')
  assert.equal(session.state.brew.cup, 'empty')

  interact('KettleRest')
  interact('Sink')
  interact('StoveTop')
  prepare()
  wait(60)
  brew(false)
  press(quickActions.drink, 6.7)
  assert.equal(session.state.brew.pouredMl, 0)
})

test('炉火未点着时，拿着装好水的壶会先收到放壶建议', () => {
  const session = createCabinSession(() => {})
  const chop = { target: 'Chop', action: 'chop' } as const
  session.press(chop, 'keyboard')
  for (let tick = 0; tick < 30; tick++) session.advance(STEP_SECONDS, chop)
  assert.equal(session.state.wood, 'split')
  session.press({ target: 'Sink', action: 'fill-kettle' }, 'keyboard')
  assert.equal(session.state.kettle.location, 'hand')
  assert.equal(coffeeSuggestion(session.state), '先把水壶放上炉顶，再生火。')
  session.press({ target: 'StoveTop', action: 'set-kettle-on-stove' }, 'keyboard')
  assert.equal(coffeeSuggestion(session.state), null)
})

test('放下水壶后，帮助从放壶切换为取边桌上的咖啡', () => {
  const state = createSimulation()
  const holdingKettle = {
    ...state,
    kettle: { ...state.kettle, location: 'hand' },
    brew: { ...state.brew, cup: 'side-table', pouredMl: 250 },
  } as const
  assert.equal(coffeeSuggestion(holdingKettle), '先把水壶放回手冲台，再拿起边桌上的杯子。')

  const { state: handsFree } = dispatchAction(holdingKettle, { type: 'interact', action: 'set-kettle-down' })
  assert.equal(coffeeSuggestion(handsFree), '杯子在边桌上。可以拿起它到窗前坐下。')
})

test('研磨松手后的循环音量降到零', () => {
  const loop = new Map<string, number>()
  const sound = createCoffeeSound({
    preload() {},
    play() {},
    setLoop(name, volume) { loop.set(name, volume) },
  })
  const state = createSimulation()
  sound.update({ ...state, holding: { action: 'grind', ticks: 1 } }, null, 1)
  assert.ok(loop.get('grind')! > 0)
  sound.update(state, null, 1)
  assert.equal(loop.get('grind'), 0)
})

test('长椅的空位可以入座，起身后回到门边', () => {
  const camera = new PerspectiveCamera()
  const eye = new Vector3(-1.7, 1.53, 1.51)
  camera.position.copy(eye)
  const targets = createCoffeeTargets()
  const pick = createAimPicker(readColliders(plan.colliders))
  for (const x of [-2.31, -1.62, -1.02]) {
    assert.equal(pick(aim(eye, new Vector3(x, .48, 2.44)), targets)?.id, 'Bench')
  }
  assert.equal(pick(aim(eye, new Vector3(-2.78, .48, 2.44)), targets), null)
  const seating = createSeating(testView(camera), [], named(targets, 'SideTable'))
  seating.setSeat('bench')
  assert.ok(camera.position.y < eye.y && camera.position.z > 2.28)
  camera.rotateY(.4)
  const gaze = camera.quaternion.clone()
  seating.setSeat(null)
  assert.ok(camera.position.equals(eye) && camera.quaternion.equals(gaze))
})
