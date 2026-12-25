import { interact, tickHold } from './actions.ts'
import {
  BLOWOUT_TICKS,
  BREW_ML,
  LOG_BURN_TICKS,
  STEP_SECONDS,
  type SimulationCommand,
  type SimulationEvent,
  type SimulationResult,
  type SimulationState,
} from './state.ts'

export { getActionHint } from './actions.ts'
export { STEP_SECONDS, createSimulation, getCabinFeedback, getCarriedItem } from './state.ts'
export type {
  ActionHint,
  CabinAction,
  CabinFeedback,
  CarriedItem,
  HoldAction,
  SimulationCommand,
  SimulationEvent,
  SimulationResult,
  SimulationState,
} from './state.ts'

/** 处理一次场景操作。取消和暂停时保留已经研磨的豆子和已注入的水。 */
export function dispatchAction(state: SimulationState, command: SimulationCommand): SimulationResult {
  switch (command.type) {
    case 'interact':
      return interact(state, command.action)
    case 'cancel':
      return { state: state.holding ? { ...state, holding: null } : state, events: [] }
    case 'set-paused':
      return { state: { ...state, paused: command.paused, holding: null }, events: [] }
  }
}

const CLOSED_ROOM_TARGETS = [11, 21, 24, 35] as const

/** 按通风和火势更新室温。关窗后需要有火才能回温。 */
function nextRoomTemperature(state: SimulationState): number {
  const logs = state.stove.phase === 'lit' ? state.stove.logs : 0
  const target = state.window.open ? 4 + logs * 4 : CLOSED_ROOM_TARGETS[logs]
  const seconds = state.window.open ? 34 : logs > 0 ? 55 : 90
  const difference = target - state.roomC
  return state.roomC + (logs > 0 ? difference : Math.min(0, difference)) * STEP_SECONDS / seconds
}

/** 模拟水壶加热或散热，离开炉顶后还能使用曾烧开的热水。 */
function nextKettle(state: SimulationState, roomC: number): SimulationState['kettle'] {
  const { kettle, stove } = state
  if (kettle.waterMl === 0) return { ...kettle, waterC: roomC }

  if (kettle.location === 'stove' && stove.phase === 'lit') {
    const rate = (1.68 + 0.12 * (stove.logs - 1)) * BREW_ML / Math.max(100, kettle.waterMl)
    const waterC = Math.min(100, kettle.waterC + rate * STEP_SECONDS)
    return { ...kettle, waterC, hasBoiled: kettle.hasBoiled || waterC === 100 }
  }

  const seconds = kettle.location === 'stove' ? 360 : 300
  const waterC = kettle.waterC + (roomC - kettle.waterC) * STEP_SECONDS / seconds
  return { ...kettle, waterC }
}

/** 推进一个固定时间步。暂停时直接返回当前状态。 */
export function stepSimulation(state: SimulationState): SimulationResult {
  if (state.paused) return { state, events: [] }

  const events: SimulationEvent[] = []
  const window = state.window.open ? { open: true, openTicks: state.window.openTicks + 1 } : state.window
  const roomC = nextRoomTemperature(state)
  const kettle = nextKettle(state, roomC)
  if (kettle.waterC === 100 && state.kettle.waterC < 100) events.push({ type: 'boiled' })

  let stove = state.stove
  if (stove.phase === 'lit') {
    const burnTicks = stove.burnTicks + 1
    if (burnTicks >= LOG_BURN_TICKS) {
      const logs = stove.logs - 1
      stove = { phase: logs > 0 ? 'lit' : 'out', logs, burnTicks: 0 }
      if (logs === 0) events.push({ type: 'fire-out', reason: 'fuel', message: '柴烧完了，添柴后重新引火' })
    } else if (window.openTicks >= BLOWOUT_TICKS && stove.logs === 1) {
      stove = { ...stove, phase: 'out', burnTicks }
      events.push({ type: 'fire-out', reason: 'wind', message: '风吹灭了炉火，关窗后重新引火' })
    } else {
      stove = { ...stove, burnTicks }
    }
  }

  const brew = state.brew.bloomTicksLeft > 0
    ? { ...state.brew, bloomTicksLeft: state.brew.bloomTicksLeft - 1 }
    : state.brew
  const next = { ...state, ticks: state.ticks + 1, stove, window, roomC, kettle, brew }
  if (!next.holding) return { state: next, events }

  const held = tickHold(next)
  return { state: held.state, events: events.concat(held.events) }
}
