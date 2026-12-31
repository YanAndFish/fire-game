import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, PlaneGeometry, Points, Scene } from 'three'
import { createCurtain } from '../src/effects/curtain.ts'
import { createWindowSnow } from '../src/effects/window-snow.ts'

/** 每次从相同的窗户和风速开始，便于比较不同室温下的雪量。 */
function windowScene() {
  const scene = new Scene()
  const sash = new Group()
  sash.position.set(-2.75, .721, -2.947)
  const update = createWindowSnow(scene, sash)
  const air = scene.getObjectByName('WindowFlakes') as Points
  const floor = scene.getObjectByName('WindowSnowpack') as Mesh
  const advance = (seconds: number, open: boolean, roomC: number) => {
    for (let i = 0; i < seconds * 10; i++) update(.1, open ? 1 : 0, open ? .65 : 0, roomC, 900, false)
  }
  return { scene, air, floor, advance, update }
}

/** 返回雪层最高处相对支撑面的高度。 */
function peak(mesh: Mesh) {
  const position = mesh.geometry.getAttribute('position')
  let height = 0
  for (let i = 0; i < position.count; i++) height = Math.max(height, position.getY(i))
  return height
}

test('开窗后地板和窗边各处都有隆起的积雪', () => {
  const { scene, air, floor, advance } = windowScene()
  advance(4, false, 5)
  assert.equal(air.visible, false)
  assert.equal(floor.visible, false)
  advance(16, true, 5)
  assert.ok(air.visible)
  assert.ok(peak(floor) > .01)
  for (const name of ['FrameSnow', 'SillSnow', 'CounterSnow']) {
    const snow = scene.getObjectByName(name) as Mesh
    assert.ok(snow.visible && peak(snow) > .001, name)
  }
  const counter = scene.getObjectByName('CounterSnow') as Mesh
  const vertices = counter.geometry.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i) + counter.position.x
    const z = vertices.getZ(i) + counter.position.z
    if (Math.hypot(x + 2.85, z + 1.5) < .07) assert.equal(vertices.getY(i), 0)
  }
  advance(5, false, 5)
  assert.equal(air.geometry.drawRange.count, 0)
  assert.ok(floor.visible)
})

test('同一批雪在暖屋融化得更快', () => {
  const warm = windowScene()
  const cold = windowScene()
  for (const room of [warm, cold]) {
    room.advance(6, true, 9)
    room.advance(5, false, 9)
  }
  assert.equal(peak(cold.floor), peak(warm.floor))
  warm.advance(12, false, 24)
  cold.advance(12, false, 5)
  assert.ok(peak(warm.floor) < peak(cold.floor))
  warm.advance(54, false, 24)
  assert.ok(warm.scene.children.every(child => !child.visible))
})

test('开窗时窗帘下摆起伏，关窗后回到静止位置', () => {
  const mesh = new Mesh(new PlaneGeometry(.5, 1.7, 4, 10).translate(0, -.85, 0))
  const curtain = createCurtain(mesh)
  const vertices = mesh.geometry.getAttribute('position')
  const rest = vertices.array.slice()
  curtain(2, 1, .65)
  assert.equal(vertices.getZ(0), 0)
  assert.ok(vertices.getZ(50) > .015)
  assert.notEqual(vertices.getZ(50), vertices.getZ(54))
  curtain(3, 0, 0)
  curtain(6, 0, 0)
  assert.deepEqual(vertices.array, rest)
})

test('预热只画最少的图元，结束后雪层隐藏', () => {
  const { scene, update, advance, floor } = windowScene()
  const snow = scene.children as (Mesh | Points)[]
  const before = snow.map(item => ({ ...item.geometry.drawRange, culled: item.frustumCulled }))
  update.warmup(() => {
    assert.equal(snow.length, 6)
    for (const item of snow) {
      assert.ok(item.visible && !item.frustumCulled)
      assert.equal(item.geometry.drawRange.count, item instanceof Points ? 1 : 3)
    }
  })
  assert.ok(snow.every(item => !item.visible))
  assert.deepEqual(snow.map(item => ({ ...item.geometry.drawRange, culled: item.frustumCulled })), before)
  advance(1, false, 12)
  assert.equal(peak(floor), 0)
})
