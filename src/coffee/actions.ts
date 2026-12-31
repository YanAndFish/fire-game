import { Box3, Vector3 } from 'three'
import { getCarriedItem } from '../simulation/index.ts'
import type { ActionTarget } from '../world/actions.ts'
import { actionTarget, type CabinAnchor } from '../world/hearth.ts'

/** 创建手冲台、炉顶、椅面和边桌上的操作目标。 */
export function createCoffeeTargets(): ActionTarget[] {
  const counter = new Vector3(1, 0, 0)

  /** 从场景清单取锚点，手冲台上的器具从通道一侧操作。 */
  function target(
    id: CabinAnchor,
    radius: number,
    action: ActionTarget['action'],
    host: string,
  ): ActionTarget {
    return actionTarget(id, action, radius, host, host === 'Counter' ? counter : undefined)
  }

  const tap = target('Sink', .22, () => 'fill-kettle', 'Counter')
  const drain: ActionTarget = {
    id: 'Drain', host: 'Counter', normal: counter, radius: .19,
    position: tap.position.clone().setY(.80),
    action: () => 'empty-kettle',
    visible: ({ kettle }) => kettle.location === 'hand' && kettle.waterMl > 0,
  }

  const cup = target('CupRest', 0.11, ({ brew }) => brew.cup === 'hand' ? 'return-cup' : 'take-cup', 'Counter')
  // 杯柄朝通道。把瞄准点放在可见的杯身，和上方滤杯留出距离。
  cup.position.add(new Vector3(0.065, 0.060, 0))

  const table = target('SideTable', 0.23, (state) =>
    getCarriedItem(state) === 'cup' ? 'set-cup-down' : 'take-cup-from-table', 'Stump')
  table.position.y += 0.055

  return [
    {
      ...target('StoveTop', 0.25, ({ kettle }) =>
        kettle.location === 'stove' ? 'take-kettle-from-stove' : 'set-kettle-on-stove', 'Stove'),
      visible: ({ kettle }) => kettle.location === 'stove' || kettle.location === 'hand',
    },
    tap, drain,
    target('KettleRest', 0.16, ({ kettle }) =>
      kettle.location === 'hand' ? 'set-kettle-down' : 'take-kettle-from-rest', 'Counter'),
    target('Beans', 0.15, () => 'take-beans', 'Counter'),
    target('Grinder', 0.15, () => 'grind', 'Counter'),
    target('Dripper', 0.115, ({ brew, kettle }) => {
      if (brew.cup === 'hand' && !brew.pouredMl) return 'return-cup'
      if (kettle.location === 'hand' && brew.dose === 'in-filter') return brew.pouredMl ? 'pour' : 'bloom'
      return brew.hasFilter ? 'add-grounds' : 'add-filter'
    }, 'Counter'),
    { ...cup, visible: ({ brew }) => brew.cup === 'dripper' || (brew.cup === 'hand' && !brew.pouredMl) },
    target('Seat', 0.25, () => 'sit', 'Chair'),
    {
      id: 'Bench', host: 'Bench', action: () => 'sit-bench',
      position: new Vector3(-2.04, .484, 2.48), radius: 0, reach: 2.15,
      bounds: new Box3(new Vector3(-2.43, .40, 2.28), new Vector3(-.93, .49, 2.83)),
    },
    { ...table, visible: ({ brew }) => brew.cup === 'hand' || brew.cup === 'side-table' },
  ]
}
