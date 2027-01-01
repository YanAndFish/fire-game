import {
  createSimulation,
  dispatchAction,
  stepSimulation,
  STEP_SECONDS,
  type SimulationEvent,
  type SimulationResult,
} from '../simulation/index.ts'
import type { ActionSelection } from './actions.ts'

/** 每次按下来自键盘、指针或屏幕按钮。 */
export type ActionInput = 'keyboard' | 'pointer' | 'button' | 'keyF'

/** 在同一个输入和同一个目标上保持的一次操作。 */
interface ActiveAction extends ActionSelection {
  /** 只有发起操作的输入松手时才取消这次操作。 */
  readonly input: ActionInput
}

/** 创建由交互事件和固定时间步共同驱动的模拟。 */
export function createCabinSession(onEvent: (event: SimulationEvent) => void) {
  let state = createSimulation()
  let active: ActiveAction | null = null
  let elapsed = 0

  /** 先写入状态，再让场景和声音读取可见结果。 */
  function apply(result: SimulationResult) {
    state = result.state
    if (!state.holding) active = null
    for (const event of result.events) onEvent(event)
  }

  return {
    /** 当前房间状态。 */
    get state() { return state },
    /** 按住动作对应的输入。当前没有按住动作时为 null。 */
    get holdingInput() { return active?.input ?? null },
    /** 尝试操作已瞄准的目标。按住期间从其他输入来的操作会忽略。 */
    press(selection: ActionSelection, input: ActionInput) {
      if (state.paused || active) return
      const result = dispatchAction(state, { type: 'interact', action: selection.action })
      if (result.state.holding) active = { ...selection, input }
      apply(result)
    },
    /** 松开对应输入。省略输入时会取消当前的按住操作。 */
    release(input?: ActionInput) {
      if (active && (!input || input === active.input)) {
        apply(dispatchAction(state, { type: 'cancel' }))
      }
    },
    /** 接受新帧时间。手中的杯子跟随玩家，喝咖啡时可以自由转头。 */
    advance(delta: number, selection: ActionSelection | null) {
      if (state.paused) return
      if (active && active.action !== 'drink' && (active.target !== selection?.target || active.action !== selection.action)) {
        apply(dispatchAction(state, { type: 'cancel' }))
      }
      elapsed += Math.min(delta, 0.1)
      while (elapsed + 1e-8 >= STEP_SECONDS) {
        elapsed = Math.max(0, elapsed - STEP_SECONDS)
        apply(stepSimulation(state))
      }
    },
    /** 暂停时清空未累计到一个时间步的帧时间。 */
    setPaused(paused: boolean) {
      if (state.paused === paused) return
      elapsed = 0
      apply(dispatchAction(state, { type: 'set-paused', paused }))
    },
  }
}
