import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createSimulation,
  dispatchAction,
  getActionHint,
  getCabinFeedback,
  getCarriedItem,
  stepSimulation,
} from '../src/simulation/index.ts'
import { light, play, prepare, replay } from './simulation/replay.ts'

test('只加木柴时，划火柴会提示先放引火物', () => {
  const loaded = play(createSimulation(), 'chop', 1.5, 'take-wood', 'add-wood')
  const refused = replay(loaded, 'ignite')
  assert.deepEqual(refused.events, [{ type: 'blocked', action: 'ignite', message: '先放入引火物' }])
  assert.equal(refused.state.stove.phase, 'out')
  assert.equal(refused.state.stove.logs, 1)
  assert.equal(play(refused.state, 'take-tinder', 'take-matches', 'add-tinder', 'ignite').stove.phase, 'lit')
})

test('不到斧头落下就松手时，没有劈好的柴可拿', () => {
  const state = play(createSimulation(), 'chop', 1.4, 'cancel', 2)
  assert.equal(state.wood, 'none')
  const chopped = replay(state, 'chop', 0.8, 'chop', 0.7, 2)
  assert.deepEqual(chopped.events, [{ type: 'action', action: 'chop' }])
  assert.equal(chopped.state.wood, 'split')
})

test('手中的木柴放回后，可以再次拾取', () => {
  const state = play(createSimulation(), 'chop', 1.5, 'take-wood', 'return-wood')
  assert.equal(getCarriedItem(state), null)
  assert.equal(play(state, 'take-wood').wood, 'carried')
})

test('关窗烧两块柴时，一分钟内室温达到 18 至 24°C', () => {
  const warm = play(light(2), 60)
  assert.ok(warm.roomC >= 18 && warm.roomC <= 24, warm.roomC.toFixed(2))
  assert.equal(getCabinFeedback(warm).comfort, 'comfortable')
})

test('旺火使室温达到过热门槛', () => {
  const hot = play(light(3), 70)
  assert.ok(hot.roomC >= 27)
  assert.equal(getCabinFeedback(hot).comfort, 'hot')
  assert.equal(hot.stove.logs, 3)
})

test('过热时开窗二十秒能降回舒适温度', () => {
  const hot = play(light(3), 70)
  const cool = play(hot, 'toggle-window', 20, 'toggle-window')
  assert.ok(hot.roomC - cool.roomC > 4)
  assert.equal(getCabinFeedback(cool).comfort, 'comfortable')
  assert.equal(cool.stove.phase, 'lit')
})

test('没有火源时，关窗后室温不会回升', () => {
  const opened = play(createSimulation(), 'toggle-window', 120)
  const closed = play(opened, 'toggle-window', 180)
  assert.ok(opened.roomC < 6)
  assert.ok(closed.roomC <= opened.roomC)
})

test('木柴烧尽后，室温能降到 15°C 以下', () => {
  const cooled = replay(light(), 450)
  assert.equal(cooled.state.stove.phase, 'out')
  assert.equal(cooled.state.stove.logs, 0)
  assert.ok(cooled.state.roomC < 15)
  assert.equal(getCabinFeedback(cooled.state).fireStrength, 0)
  assert.ok(cooled.events.some((event) => event.type === 'fire-out' && event.reason === 'fuel'))
  const reheated = play(cooled.state, 'chop', 1.5, 'take-wood', 'add-wood', 'add-tinder', 'ignite', 100)
  assert.equal(getCabinFeedback(reheated).comfort, 'comfortable')
})

test('稳定火势能在 45 至 60 秒烧开一壶水', () => {
  const started = play(light(2), 120, 'fill-kettle', 'set-kettle-on-stove')
  const beforeBoil = play(started, 45)
  assert.equal(beforeBoil.kettle.hasBoiled, false)
  const boiled = replay(beforeBoil, 15)
  assert.equal(boiled.state.kettle.waterC, 100)
  assert.equal(boiled.state.kettle.hasBoiled, true)
  assert.equal(getCabinFeedback(boiled.state).kettleBoiling, true)
  assert.deepEqual(boiled.events, [{ type: 'boiled' }])
})

test('研磨途中松手后，从已磨的进度接着磨', () => {
  const partial = play(createSimulation(), 'take-beans', 'grind', 2, 'cancel', 20)
  assert.equal(partial.brew.grindTicks, 40)
  assert.equal(partial.brew.dose, 'beans')
  assert.equal(play(partial, 'grind', 4).brew.dose, 'ground')
})

test('闷蒸时吹熄炉火后，可用剩柴重新烧水冲完咖啡', () => {
  const leaning = play(prepare(light()), 'toggle-window', 45)
  assert.equal(leaning.stove.phase, 'lit')
  assert.equal(getCabinFeedback(leaning).draftStrength, 1)
  const started = play(leaning, 'bloom', 'set-kettle-on-stove')
  assert.equal(started.brew.pouredMl, 40)
  assert.equal(started.brew.bloomTicksLeft, 240)
  const stopped = replay(started, 7)
  assert.ok(stopped.events.some((event) => event.type === 'fire-out' && event.reason === 'wind'))
  assert.equal(stopped.state.stove.phase, 'out')
  assert.equal(stopped.state.stove.logs, 1)
  assert.equal(stopped.state.brew.dose, 'in-filter')
  assert.equal(stopped.state.brew.pouredMl, 40)
  assert.ok(stopped.state.brew.bloomTicksLeft > 0)
  assert.equal(getActionHint(stopped.state, 'ignite').message, '先放入引火物')
  const primed = play(stopped.state, 'add-tinder')
  assert.equal(getActionHint(primed, 'ignite').message, '风太大，关窗后再点火')
  const finished = play(primed, 'toggle-window', 'ignite', 8, 'take-kettle-from-stove', 'pour', 10.5,
    'set-kettle-down', 'take-cup', 'sit', 'drink', 6.7)
  assert.equal(finished.seat, 'chair')
  assert.equal(finished.brew.cup, 'hand')
  assert.equal(finished.stove.logs, 1)
})

test('注水中途停下并回炉加热后，可以从已注入的水量接着冲', () => {
  const filter = prepare(light(2))
  assert.equal(getActionHint(filter, 'pour').message, '先为咖啡闷蒸')
  const blooming = play(filter, 'bloom')
  assert.equal(getActionHint(blooming, 'pour').message, '等咖啡闷蒸完再注水')
  const partial = play(blooming, 12, 'pour', 3, 'cancel', 100)
  assert.equal(partial.brew.pouredMl, 100)
  assert.equal(partial.kettle.waterMl, 150)
  assert.ok(partial.kettle.waterC < 85)
  assert.equal(getActionHint(partial, 'pour').message, '水凉了，把水壶放回炉上加热')
  const reheated = play(partial, 'set-kettle-on-stove', 12, 'take-kettle-from-stove')
  const finished = play(reheated, 'pour', 7.5)
  assert.equal(finished.brew.pouredMl, 250)
  assert.equal(finished.kettle.waterMl, 0)
  assert.equal(finished.brew.cup, 'dripper')
})

test('注水时水温降到 85°C 以下会自动停手', () => {
  let state = play(prepare(light(2)), 'bloom', 12)
  while (state.kettle.waterC > 85.15) state = stepSimulation(state).state
  assert.ok(state.kettle.waterC >= 85)
  const poured = replay(state, 'pour', 3)
  assert.equal(poured.state.holding, null)
  assert.ok(poured.events.some((event) => event.type === 'blocked' && event.action === 'pour'))
  assert.ok(poured.state.brew.pouredMl > 40 && poured.state.brew.pouredMl < 100)
})

test('暂停时冻结时间，恢复后需要重新按键才会研磨', () => {
  const active = play(light(), 'fill-kettle', 'set-kettle-on-stove', 'toggle-window', 'take-beans', 'grind', 1)
  const paused = dispatchAction(active, { type: 'set-paused', paused: true }).state
  const waited = replay(paused, 300)
  assert.strictEqual(waited.state, paused)
  assert.deepEqual(waited.events, [])
  const resumed = dispatchAction(waited.state, { type: 'set-paused', paused: false }).state
  const after = play(resumed, 2)
  assert.equal(after.brew.grindTicks, active.brew.grindTicks)
  assert.equal(after.ticks, active.ticks + 40)
  assert.equal(after.window.openTicks, active.window.openTicks + 40)
})

test('空手入座后可以开关窗和起身', () => {
  const seated = play(createSimulation(), 'sit', 'toggle-window')
  assert.ok(seated.seat && seated.window.open)
  const standing = play(seated, 'toggle-window', 'stand')
  assert.equal(standing.seat, null)
  assert.equal(standing.window.open, false)
})

test('咖啡喝完后可以重新取料冲第二杯', () => {
  const brewed = play(prepare(light(2)), 'bloom', 12, 'pour', 10.5)
  assert.equal(getActionHint(brewed, 'take-cup').message, '先放下手中的物品')
  const seated = play(brewed, 'set-kettle-down', 'take-cup', 'sit', 'set-cup-down', 180)
  assert.equal(seated.stove.phase, 'lit')
  assert.equal(getCabinFeedback(seated).comfort, 'comfortable')
  const second = play(seated, 'take-cup-from-table', 'drink', 6.7, 'stand', 'return-cup', 'take-kettle-from-rest',
    'fill-kettle', 'set-kettle-on-stove', 'add-filter', 'take-beans', 'grind', 6, 'add-grounds', 50,
    'take-kettle-from-stove', 'bloom', 12, 'pour', 10.5, 'set-kettle-down', 'take-cup', 'sit', 'drink', 6.7)
  assert.equal(second.brew.cup, 'hand')
  assert.equal(second.brew.pouredMl, 0)
  assert.equal(second.seat, 'chair')
})

test('相同命令和等待时间得到相同状态与事件', () => {
  const start = prepare(light(2))
  const commands = ['bloom', 12, 'pour', 2, 'cancel', 3, 'pour', 8.5, 'set-kettle-down', 'take-cup', 'sit', 'drink', 6.7] as const
  const first = replay(start, ...commands)
  assert.deepEqual(first, replay(start, ...commands))
  assert.equal(first.state.brew.cup, 'hand')
  assert.equal(start.brew.pouredMl, 0)
})

test('给剩余热水补满冷水后需要重新烧开', () => {
  const start = play(prepare(light(2)), 'bloom')
  const filled = play(start, 'fill-kettle')
  assert.equal(filled.kettle.waterMl, 250)
  assert.equal(filled.kettle.waterC, (210 * start.kettle.waterC + 40 * 12) / 250)
  assert.equal(filled.kettle.hasBoiled, false)
  assert.equal(getActionHint(filled, 'fill-kettle').enabled, false)
  assert.equal(getActionHint(play(filled, 12), 'pour').message, '先把水烧开')
  const finished = play(filled, 'set-kettle-on-stove', 16, 'take-kettle-from-stove', 'pour', 10.5)
  assert.equal(finished.brew.cup, 'dripper')
  assert.equal(finished.kettle.waterMl, 40)
})

test('中途倒空水壶后可以补水烧开接着冲', () => {
  const partial = play(prepare(light(2)), 'bloom', 12, 'pour', 3, 'cancel')
  const emptied = play(partial, 'empty-kettle')
  assert.equal(emptied.kettle.waterMl, 0)
  assert.equal(emptied.kettle.hasBoiled, false)
  assert.equal(emptied.kettle.location, 'hand')
  assert.equal(getActionHint(emptied, 'empty-kettle').enabled, false)
  assert.deepEqual(emptied.brew, partial.brew)
  const brewed = play(emptied, 'fill-kettle', 'set-kettle-on-stove', 55, 'take-kettle-from-stove', 'pour', 8)
  assert.equal(brewed.brew.cup, 'dripper')
  assert.equal(brewed.kettle.waterMl, partial.brew.pouredMl)
})

test('水用尽时注水停止并保留滤杯里的水量', () => {
  const partial = play(prepare(light(2)), 'bloom', 12)
  const { state } = replay({ ...partial, kettle: { ...partial.kettle, waterMl: 3 } }, 'pour', 1)
  assert.equal(state.kettle.waterMl, 0)
  assert.equal(state.brew.pouredMl, 43)
  assert.equal(state.holding, null)
  assert.equal(state.brew.cup, 'empty')
})

test('空杯在边桌时不能冲下一杯', () => {
  const brewed = play(prepare(light(2)), 'bloom', 12, 'pour', 10.5, 'set-kettle-down', 'take-cup', 'sit', 'drink', 6.7)
  assert.equal(getActionHint(brewed, 'drink').enabled, false)
  const away = play(brewed, 'set-cup-down', 'stand', 'take-kettle-from-rest', 'fill-kettle')
  assert.equal(getActionHint(away, 'bloom').message, '先把边桌上的杯子放回手冲台')
})

test('站着或坐在门边长椅上都能喝完手中的咖啡', () => {
  const cup = play(prepare(light(2)), 'bloom', 12, 'pour', 10.5, 'set-kettle-down', 'take-cup')
  const bench = play(cup, 'sit-bench')
  assert.equal(bench.seat, 'bench')
  for (const state of [cup, bench]) {
    const empty = play(state, 'drink', 6.7)
    assert.equal(empty.seat, state.seat)
    assert.equal(empty.brew.cup, 'hand')
    assert.equal(empty.brew.pouredMl, 0)
    assert.equal(getActionHint(empty, 'drink').enabled, false)
  }
  assert.equal(play(bench, 'stand').seat, null)
})

test('喝到一半松手，放到边桌再拿起时保留剩余咖啡', () => {
  const cup = play(prepare(light(2)), 'bloom', 12, 'pour', 10.5, 'set-kettle-down', 'take-cup')
  const raised = play(cup, 'drink', .4)
  assert.equal(raised.brew.pouredMl, 250)
  const sip = play(raised, 2.5)
  assert.equal(sip.brew.pouredMl, 150)
  assert.equal(getCabinFeedback(sip).holdProgress, .4)
  const stopped = play(sip, 'cancel', 10, 'set-cup-down', 'take-kettle-from-rest')
  assert.equal(getActionHint(stopped, 'pour').enabled, false)
  const back = play(stopped, 'set-kettle-down', 'take-cup-from-table')
  assert.equal(back.brew.pouredMl, 150)
  const finished = replay(back, 'drink', 4.2)
  assert.deepEqual(finished.events, [{ type: 'action', action: 'drink' }])
  assert.equal(finished.state.brew.pouredMl, 0)
  assert.equal(finished.state.brew.cup, 'hand')
})

test('喝咖啡时暂停会放下杯沿并保存余量', () => {
  const cup = play(prepare(light(2)), 'bloom', 12, 'pour', 10.5, 'set-kettle-down', 'take-cup')
  const sip = play(cup, 'drink', 2.2)
  const paused = dispatchAction(sip, { type: 'set-paused', paused: true }).state
  const resumed = dispatchAction(paused, { type: 'set-paused', paused: false }).state
  assert.equal(getCabinFeedback(resumed).holdProgress, null)
  assert.equal(play(resumed, 2).brew.pouredMl, sip.brew.pouredMl)
})
