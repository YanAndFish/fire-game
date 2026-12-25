import { Vector3 } from 'three'
import { getCarriedItem } from '../simulation/index.ts'
import plan from '../view/cabin.json' with { type: 'json' }
import type { ActionTarget } from '../world/actions.ts'

/** 创建手冲台、炉顶、椅面和边桌上的操作目标。 */
export function createCoffeeTargets(): ActionTarget[] {
  const counter = new Vector3(1, 0, 0)

  /** 从场景清单取锚点，手冲台上的器具从通道一侧操作。 */
  function target(
    id: keyof typeof plan.anchors,
    radius: number,
    action: ActionTarget['action'],
    host: string,
  ): ActionTarget {
    return {
      id, position: new Vector3().fromArray(plan.anchors[id]), radius, action, host,
      normal: host === 'Counter' ? counter : undefined,
    }
  }

  const cup = target('CupRest', 0.11, () => 'take-cup', 'Counter')
  // 杯柄朝通道。把瞄准点放在可见的杯身，和上方滤杯留出距离。
  cup.position.add(new Vector3(0.065, 0.060, 0))

  const table = target('SideTable', 0.23, (state) =>
    getCarriedItem(state) === 'cup' ? 'set-cup-down' : 'take-cup-from-table', 'Stump')
  table.position.y += 0.055

  return [
    target('StoveTop', 0.21, ({ kettle }) =>
      kettle.location === 'stove' ? 'take-kettle-from-stove' : 'set-kettle-on-stove', 'Stove'),
    target('Sink', 0.22, () => 'fill-kettle', 'Counter'),
    target('KettleRest', 0.16, ({ kettle }) =>
      kettle.location === 'hand' ? 'set-kettle-down' : 'take-kettle-from-rest', 'Counter'),
    target('Beans', 0.15, () => 'take-beans', 'Counter'),
    target('Grinder', 0.15, () => 'grind', 'Counter'),
    target('Dripper', 0.115, ({ brew, kettle }) => {
      if (kettle.location === 'hand' && brew.dose === 'in-filter') return brew.pouredMl ? 'pour' : 'bloom'
      return brew.hasFilter ? 'add-grounds' : 'add-filter'
    }, 'Counter'),
    cup,
    target('Seat', 0.25, () => 'sit', 'Chair'),
    table,
  ]
}
