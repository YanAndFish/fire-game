import assert from 'node:assert/strict'
import {
  STEP_SECONDS,
  createSimulation,
  dispatchAction,
  stepSimulation,
  type CabinAction,
  type SimulationEvent,
  type SimulationState,
} from '../../src/simulation/index.ts'

type ReplayCommand = CabinAction | 'cancel' | number

/** 从指定状态回放动作和等待时间，返回过程中出现的事件。 */
export function replay(start: SimulationState, ...commands: ReplayCommand[]) {
  let state = start
  const events: SimulationEvent[] = []
  for (const command of commands) {
    if (typeof command === 'number') {
      for (let tick = 0; tick < Math.round(command / STEP_SECONDS); tick++) {
        const result = stepSimulation(state)
        state = result.state
        events.push(...result.events)
      }
    } else {
      const result = dispatchAction(state, command === 'cancel'
        ? { type: 'cancel' }
        : { type: 'interact', action: command })
      state = result.state
      events.push(...result.events)
    }
  }
  return { state, events }
}

/** 执行预期都能成功的动作。 */
export function play(start: SimulationState, ...commands: ReplayCommand[]) {
  const { state, events } = replay(start, ...commands)
  const blocked = events.find((event) => event.type === 'blocked')
  assert.equal(blocked, undefined, blocked?.message)
  return state
}

const SPLIT_AND_LOAD = ['chop', 1.5, 'take-wood', 'add-wood'] as const

/** 从进屋开始生火，并按需添至一到三块柴。 */
export function light(logs: 1 | 2 | 3 = 1): SimulationState {
  let state = play(createSimulation(), ...SPLIT_AND_LOAD, 'take-tinder', 'take-matches', 'add-tinder', 'ignite')
  for (let i = 1; i < logs; i++) state = play(state, ...SPLIT_AND_LOAD)
  return state
}

/** 在启动炉火后，把热水和已布置的滤杯准备好。 */
export function prepare(state: SimulationState): SimulationState {
  return play(state, 'take-beans', 'grind', 6, 'add-filter', 'add-grounds',
    'fill-kettle', 'set-kettle-on-stove', 55, 'take-kettle-from-stove')
}
