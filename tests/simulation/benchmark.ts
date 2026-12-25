import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { dispatchAction, stepSimulation, type SimulationState } from '../../src/simulation/index.ts'
import { light, play } from './replay.ts'

const steps = 100_000
const start = play(light(3), 'fill-kettle', 'set-kettle-on-stove')

/** 连续推进指定步数，在柴烧完一块时补柴，让各次测量经过相同的加热和燃烧过程。 */
function run(initial: SimulationState, count: number): SimulationState {
  let state = initial
  for (let i = 0; i < count; i++) {
    if (state.stove.logs < 3 && !state.holding) {
      state = dispatchAction(state, { type: 'interact', action: 'chop' }).state
    }
    state = stepSimulation(state).state
    if (state.wood === 'split') {
      state = dispatchAction(state, { type: 'interact', action: 'take-wood' }).state
      state = dispatchAction(state, { type: 'interact', action: 'add-wood' }).state
    }
  }
  return state
}

run(start, 10_000)
const samples = Array.from({ length: 5 }, () => {
  const startedAt = performance.now()
  const state = run(start, steps)
  return { state, ms: performance.now() - startedAt }
})

for (const { state, ms } of samples) {
  assert.equal(state.ticks - start.ticks, steps)
  assert.equal(state.stove.phase, 'lit')
  assert.equal(state.stove.logs, 3)
  assert.equal(state.kettle.waterC, 100)
  assert.deepEqual(state, samples[0].state)
  console.log(`Node ${process.version}，${steps} 步共 ${ms.toFixed(3)} 毫秒，平均 ${(ms / steps).toFixed(6)} 毫秒/步`)
}
console.log('五次最终状态一致')
