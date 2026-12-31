import { Box3, Raycaster, Vector3, type Intersection } from 'three'
import type { SimulationState } from '../simulation/index.ts'
import plan from '../view/cabin.json' with { type: 'json' }
import type { CabinView } from '../view/cabin.ts'
import { hearthActions, type ActionTarget } from './actions.ts'

/** 木屋导出的操作部位。 */
export type CabinAnchor = keyof typeof plan.anchors

/** 从资源清单读取一个可供场景绑定的操作点。 */
export function actionTarget(
  id: CabinAnchor,
  action: ActionTarget['action'],
  radius: number,
  host?: string,
  normal?: Vector3,
): ActionTarget {
  return { id, action, position: new Vector3().fromArray(plan.anchors[id]), radius, host, normal }
}

/** 返回炉火与窗户的动作，以及每帧刷新窗把手位置的方法。 */
export function createHearthTargets({ model }: Pick<CabinView, 'model'>) {
  const sash = model.getObjectByName('WindowSash')!
  const stove = model.getObjectByName('Stove')!
  const woodenWalls = model.getObjectByName('Cabin_Pine')!
  const windowSight = new Raycaster()
  const hits: Intersection[] = []
  /** 前墙的碰撞盒用于行走。看向窗扇时用实际木墙检查窗洞。 */
  const isObscured: NonNullable<ActionTarget['isObscured']> = (sight, distance) => {
    windowSight.ray.copy(sight)
    windowSight.far = distance
    hits.length = 0
    return windowSight.intersectObject(woodenWalls, false, hits).length > 0
  }
  const handleLocal = new Vector3(1.1, 0.693, 0.138)
  const handle: ActionTarget = {
    ...actionTarget('WindowInteraction', hearthActions.WindowInteraction, 0.23, 'FrontWall'),
    isObscured,
  }
  // 用窗洞朝向屋内的一面选取，斜看时准星落在旁边的立柱上就不会选中。
  const frameFace = -2.8955
  const frame: ActionTarget = {
    ...actionTarget('WindowInteraction', hearthActions.WindowInteraction, 0, 'FrontWall'),
    id: 'OpenWindowFrame',
    position: new Vector3(-2.146, 1.351, frameFace),
    bounds: new Box3(new Vector3(-2.75, .721, frameFace), new Vector3(-1.542, 1.981, frameFace)),
    reach: 2.1,
  }
  const front = new Vector3(0, 0, 1).transformDirection(stove.matrixWorld)
  const logs = actionTarget('Logs', hearthActions.Logs, 0.24, 'SplitPile')
  const targets: ActionTarget[] = [
    handle,
    frame,
    actionTarget('Chop', hearthActions.Chop, 0.36, 'ChoppingBlock'),
    { ...logs, visible: ({ wood }) => wood !== 'none' },
    actionTarget('StoveInteraction', hearthActions.StoveInteraction, 0.34, 'Stove', front),
    actionTarget('Tinder', hearthActions.Tinder, 0.17, 'Supplies'),
    actionTarget('Matches', hearthActions.Matches, 0.16, 'Supplies'),
    actionTarget('Thermometer', hearthActions.Thermometer, 0.22),
  ]
  return {
    targets,
    /** 让操作点跟着把手转动。 */
    update() {
      handle.position.copy(handleLocal)
      sash.localToWorld(handle.position)
    },
  }
}

/** 根据手中的柴、炉火和室温，提供当前可以做的一步。 */
export function hearthSuggestion({ wood, stove, window, roomC, hasTinder, hasMatches }: SimulationState): string {
  if (roomC >= 27 && !window.open) return '屋里偏热。去左边的小窗，开窗通风。'
  if (wood === 'carried') {
    return stove.logs === 3 ? '炉里已有三块柴。可把手里的柴放回木墩旁。' : '去右侧炉门前，把柴放进去。'
  }
  if (stove.phase !== 'lit' && stove.logs > 0) {
    if (window.open) return '先去左边的小窗关窗，再回炉边点火。'
    if (stove.phase === 'out' && !hasTinder) return '回入口旁的小桌，拿起桦皮卷。旁边是红色火柴盒。'
    if (!hasMatches) return '回入口旁的小桌，拿起桦皮卷旁的红色火柴盒。'
    return stove.phase === 'primed'
      ? '对准炉门，划火柴。'
      : '对准炉门，放入桦皮引火。'
  }
  if (stove.logs === 3) return window.open
    ? '开窗正在降温。感觉合适时可以关窗。'
    : '炉里已有三块柴。等烧完一块，再添柴。'
  if (wood === 'split') return '低头拿起木墩旁劈好的柴。'
  if (window.open && (roomC < 24 || stove.logs <= 1)) return '去左边的小窗关窗，留住屋内的暖气。'
  if (stove.logs < 2) return '去入口右侧的劈柴台，对准圆木，按住不放就能劈柴。'
  if (window.open) return '开窗正在降温。感觉合适时可以关窗。'
  return '炉火正在给屋子升温。可以添柴，或到窗前看雪。'
}
