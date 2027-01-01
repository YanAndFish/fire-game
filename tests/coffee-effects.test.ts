import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, BoxGeometry, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three'
import { createSlosh } from '../src/coffee/slosh.ts'
import { createCoffeeEffects } from '../src/coffee/effects.ts'
import { createSimulation } from '../src/simulation/index.ts'
import plan from '../src/view/cabin.json' with { type: 'json' }
import { readColliders, walk } from '../src/world/collision.ts'

const colliders = readColliders(plan.colliders)

/** 创建可测量的壶和杯，并提供画面更新需要的器具锚点。 */
function createView() {
  const scene = new Scene()
  const model = new Group()
  scene.add(model)
  for (const name of [
    'Brewer', 'FilterPaper', 'CoffeeGrounds', 'WetGrounds', 'BeanJar',
    'GrinderHandle', 'PaperStack', 'Faucet', 'StoveTop', 'SideTable',
  ]) {
    const part = new Group()
    part.name = name
    if (name === 'SideTable') part.position.fromArray(plan.anchors.SideTable)
    model.add(part)
  }
  const kettle = new Mesh(new BoxGeometry(0.37, 0.245, 0.22).translate(0, 0.1225, 0))
  const cup = new Mesh(new BoxGeometry(0.17, 0.122, 0.13).translate(0.02, 0.061, 0))
  kettle.name = 'Kettle'
  cup.name = 'Cup'
  kettle.position.fromArray(plan.anchors.KettleRest)
  cup.position.fromArray(plan.anchors.CupRest)
  const spout = new Group()
  const liquid = new Group()
  spout.name = 'Spout'
  liquid.name = 'CoffeeInCup'
  kettle.add(spout)
  cup.add(liquid)
  model.add(kettle, cup)
  const camera = new PerspectiveCamera(54, 16 / 9, 0.028, 240)
  return { camera, kettle, cup, effects: createCoffeeEffects({ model, scene, camera }) }
}

/** 每帧检查手上器具与障碍的距离，包括走到行走边界后的画面。 */
function checkApproach(
  obstacle: string,
  item: 'kettle' | 'cup',
  position: [number, number, number],
  yaw: number,
  pitch: number,
) {
  const { camera, kettle, cup, effects } = createView()
  const state = createSimulation()
  const holding = item === 'kettle'
    ? { ...state, kettle: { ...state.kettle, location: 'hand' as const } }
    : { ...state, brew: { ...state.brew, cup: 'hand' as const } }
  const prop = item === 'kettle' ? kettle : cup
  const wall = colliders.find(({ name }) => name === obstacle)!
  const step = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(0.035)
  camera.position.fromArray(position)
  camera.rotation.set(pitch, yaw, 0, 'YXZ')
  for (let frame = 0; frame < 44; frame++) {
    walk(camera.position, step, colliders)
    effects.update(holding, 0.025)
    assert.ok(!wall.bounds.intersectsBox(new Box3().setFromObject(prop)), `走近 ${obstacle} 的第 ${frame} 帧`)
    const center = camera.worldToLocal(prop.getWorldPosition(new Vector3()))
    assert.ok(center.z < -camera.near, '器具在相机近裁剪面前方')
  }
  effects.dispose()
}

test('端着水壶走近窗墙时壶身留在室内', () => {
  checkApproach('FrontWall', 'kettle', [-1.4, 1.53, -1.58], 0, 0)
})

test('端着咖啡走近窗墙时杯身留在室内', () => {
  checkApproach('FrontWall', 'cup', [-1.4, 1.53, -1.58], 0, 0)
})

test('提着水壶俯看手冲台时壶底不穿过台面', () => {
  checkApproach('Counter', 'kettle', [-1.35, 1.53, -0.25], Math.PI / 2, -0.67)
})

test('提着水壶走近炉门时壶嘴留在炉外', () => {
  checkApproach('Stove', 'kettle', [2.015, 1.53, 0.44], 0.06, -0.31)
})

test('端着咖啡走近炉门时杯身留在炉外', () => {
  checkApproach('Stove', 'cup', [2.015, 1.53, 0.44], 0.06, -0.31)
})

test('坐下看向边桌时，手里的杯底高于木扶手', () => {
  const { camera, cup, effects } = createView()
  camera.position.fromArray(plan.cameras.seat.position)
  camera.lookAt(new Vector3().fromArray(plan.anchors.SideTable))
  const state = createSimulation()
  effects.update({ ...state, seat: 'chair' as const, brew: { ...state.brew, cup: 'hand' } }, 0.025)
  assert.ok(new Box3().setFromObject(cup).min.y > 0.73)
  effects.dispose()
})

test('从座位把杯子放到树墩上时，杯底越过扶手后才落到桌面', () => {
  const { camera, cup, effects } = createView()
  const table = new Vector3().fromArray(plan.anchors.SideTable)
  camera.position.fromArray(plan.cameras.seat.position)
  camera.lookAt(table)
  const state = { ...createSimulation(), seat: 'chair' as const }
  effects.update({ ...state, brew: { ...state.brew, cup: 'hand' } }, 0.025)
  const placing = { ...state, brew: { ...state.brew, cup: 'side-table' as const } }
  for (let i = 0; i < 48; i++) {
    effects.update(placing, 0.025)
    const bounds = new Box3().setFromObject(cup)
    if (bounds.min.x < 0.12) assert.ok(bounds.min.y > 0.73)
  }
  assert.ok(cup.position.distanceTo(table) < 0.001)
  effects.dispose()
})

test('接水时壶内水位逐渐升高', () => {
  const { effects, kettle } = createView()
  const initial = createSimulation()
  const state = { ...initial, kettle: { ...initial.kettle, location: 'hand' as const, waterMl: 250 } }
  effects.update(initial, 0)
  effects.onEvent({ type: 'action', action: 'fill-kettle' })
  const water = kettle.getObjectByName('KettleWater')!
  for (let i = 0; i < 12; i++) effects.update(state, .05)
  assert.ok(water.visible)
  const partial = water.position.y
  assert.equal(effects.flow, 'fill')
  for (let i = 0; i < 20; i++) effects.update(state, .05)
  assert.ok(partial > 0 && water.position.y > partial)
  assert.ok(water.position.y < .193)
  effects.dispose()
  assert.equal(kettle.getObjectByName('KettleWater'), undefined)
})

test('俯视查看时壶身竖直且水位随剩余水量下降', () => {
  const { effects, kettle, camera } = createView()
  const initial = createSimulation()
  camera.position.set(-1.85, 1.53, .3)
  camera.rotation.set(-1.15, 1.2, 0, 'YXZ')
  const water = kettle.getObjectByName('KettleWater')!
  let height = Infinity
  for (const waterMl of [250, 210, 60, 0]) {
    const state = { ...initial, kettle: { ...initial.kettle, location: 'hand' as const, waterMl } }
    effects.update(state, .05, true)
    assert.ok(new Vector3(0, 1, 0).applyQuaternion(kettle.quaternion).y > .9999)
    assert.equal(water.visible, waterMl > 0)
    if (waterMl > 0) {
      assert.ok(water.position.y < height)
      height = water.position.y
    }
  }
})

test('喝完后空杯回到手中', () => {
  const { effects, cup, camera } = createView()
  const initial = createSimulation()
  camera.position.fromArray(plan.cameras.seat.position)
  const state = { ...initial, seat: 'chair' as const, brew: { ...initial.brew, cup: 'hand' as const } }
  effects.update({ ...state, brew: { ...state.brew, pouredMl: 250 } }, 0)
  const hand = cup.position.clone()
  for (let ticks = 1; ticks <= 133; ticks++) {
    const pouredMl = 250 - 2 * Math.max(0, ticks - 8)
    effects.update({ ...state, holding: { action: 'drink', ticks }, brew: { ...state.brew, pouredMl } }, .05)
    if (ticks === 24) {
      assert.ok(cup.position.distanceTo(camera.position) < hand.distanceTo(camera.position))
      assert.ok(cup.rotation.x > .12)
    }
  }
  effects.onEvent({ type: 'action', action: 'drink' })
  for (let i = 0; i < 32; i++) {
    effects.update(state, .05)
    assert.ok(cup.visible && cup.position.distanceTo(camera.position) < 1)
  }
  assert.equal(cup.getObjectByName('CoffeeInCup')!.visible, false)
  assert.ok(hand.distanceTo(cup.position) < .001)
})

test('端杯行走时液面起伏，停步后恢复平静', () => {
  const cup = new Group()
  const liquid = new Group()
  const surface = new Mesh(new BoxGeometry(.09, .001, .04))
  liquid.add(surface)
  cup.add(liquid)
  const slosh = createSlosh(cup, liquid)
  const vertices = surface.geometry.getAttribute('position')
  const before = vertices.array.slice()
  slosh(true, 0)
  for (let i = 0; i < 45; i++) {
    cup.position.x += 1.72 / 60
    slosh(true, 1 / 60)
  }
  assert.notDeepEqual(vertices.array, before)
  const moving = vertices.array.slice()
  for (let i = 0; i < 8; i++) slosh(true, 1 / 60)
  assert.notDeepEqual(vertices.array, moving)
  for (let i = 0; i < 300; i++) slosh(true, 1 / 60)
  assert.deepEqual(vertices.array, before)
})
