import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Uniform } from 'three'
import { LOG_BURN_TICKS } from '../src/simulation/state.ts'
import { createFuelStack } from '../src/view/fuel.ts'

/** 建立三根可单独检查位置和炭化程度的柴。 */
function stack() {
  const pieces = [.665, .656, .653].map(height => {
    const log = new Group()
    log.position.y = height
    return { log, burn: new Uniform(0) }
  })
  pieces[0].log.rotation.z = .274
  return { pieces, sync: createFuelStack(pieces) }
}

test('添柴时只有新柴从干木开始', () => {
  const { pieces: [first, second], sync } = stack()
  sync(1, LOG_BURN_TICKS / 2)
  sync(2, LOG_BURN_TICKS / 2)
  assert.equal(first.burn.value, .5)
  assert.equal(second.burn.value, 0)
  sync(2, LOG_BURN_TICKS * .75)
  assert.ok(second.burn.value > 0 && second.burn.value < first.burn.value)
})

test('熄火期间燃烧步数不变时保留炭化程度', () => {
  const { pieces, sync } = stack()
  sync(2, 0)
  sync(2, 780)
  const before = pieces.map(piece => piece.burn.value)
  for (let frame = 0; frame < 100; frame++) sync(2, 780)
  assert.deepEqual(pieces.map(piece => piece.burn.value), before)
  sync(2, 781)
  assert.ok(pieces[0].burn.value > before[0])
})

test('一根柴烧尽后，下一根柴从预热后的程度开始燃烧', () => {
  const { pieces: [first, second], sync } = stack()
  sync(2, 0)
  sync(2, LOG_BURN_TICKS - 1)
  const warm = second.burn.value
  assert.ok(warm > 0 && warm < .5)
  assert.ok(first.log.position.y < .55)
  sync(1, 0)
  assert.ok(!first.log.visible && second.log.visible)
  assert.equal(second.burn.value, warm)
  sync(2, 1)
  assert.equal(first.burn.value, 0)
  assert.ok(second.burn.value > warm)
  sync(1, 0)
  assert.ok(first.log.visible && !second.log.visible)
})

test('长柴有短柴支撑时才翘起右端', () => {
  const { pieces: [first, second, third], sync } = stack()
  sync(1, 0)
  assert.equal(first.log.rotation.z, 0)
  sync(3, 0)
  assert.ok(first.log.rotation.z > .25 && second.log.visible && third.log.visible)
  sync(0, 0)
  assert.ok(!first.log.visible && !second.log.visible && !third.log.visible)
  sync(1, 0)
  assert.equal(first.log.rotation.z, 0)
  assert.equal(first.log.scale.y, 1)
})

test('添柴和旧柴烧尽发生在同一帧时，新柴从干木开始', () => {
  const { pieces: [long], sync } = stack()
  sync(1, LOG_BURN_TICKS - 1)
  sync(1, 0)
  assert.ok(long.log.visible)
  assert.equal(long.burn.value, 0)
  assert.equal(long.log.scale.y, 1)
  sync(1, 1)
  assert.equal(long.burn.value, 1 / LOG_BURN_TICKS)
})
