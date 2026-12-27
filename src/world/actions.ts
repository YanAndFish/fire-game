import { getActionHint, type CabinAction, type SimulationState } from '../simulation/index.ts'
import type { AimTarget } from '../player/aim.ts'

/** 一个场景目标，以及玩家当前状态下可对它做的事。 */
export interface ActionTarget extends AimTarget {
  /** 返回目标对应的动作。返回 null 时目标只显示读数。 */
  readonly action: (state: SimulationState) => CabinAction | null
  /** 判断目标当前是否可瞄准。省略时始终可以瞄准。 */
  readonly visible?: (state: SimulationState) => boolean
}

/** 这次瞄准可以触发的动作。 */
export interface ActionSelection {
  /** 目标的唯一名称。 */
  readonly target: string
  /** 当前可尝试的模拟动作。动作前置条件由模拟检查。 */
  readonly action: CabinAction
}

/** 生火和调温的交互锚点。 */
export const hearthActions = {
  WindowInteraction: () => 'toggle-window',
  Chop: () => 'chop',
  Logs: ({ wood }) => wood === 'carried' ? 'return-wood' : 'take-wood',
  StoveInteraction: ({ wood, stove }) => {
    if (wood === 'carried' || stove.logs === 0) return 'add-wood'
    if (stove.phase === 'lit') return null
    return stove.phase === 'primed' ? 'ignite' : 'add-tinder'
  },
  Tinder: () => 'take-tinder',
  Matches: () => 'take-matches',
  Thermometer: () => null,
} satisfies Record<string, ActionTarget['action']>

/** 返回当前可执行的按住动作，用于区分按住和拖动。 */
export function canHold(state: SimulationState, selection: ActionSelection | null): boolean {
  if (!selection) return false
  const hint = getActionHint(state, selection.action)
  return hint.mode === 'hold' && hint.enabled
}
