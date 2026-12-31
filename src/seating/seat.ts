import { Quaternion, Vector3 } from 'three'
import type { SimulationState } from '../simulation/index.ts'
import type { CabinView } from '../view/cabin.ts'
import type { ActionSelection, ActionTarget } from '../world/actions.ts'

/** 从按键或屏幕按钮触发的动作。 */
export const quickActions = {
  drink: { target: 'HeldCup', action: 'drink' },
  stand: { target: 'Seat', action: 'stand' },
} satisfies Record<string, ActionSelection>

/** 坐姿时瞄准射线从椅内出发。 */
export const SEAT_COLLIDER = 'Chair'

/** 在坐姿与站姿之间切换相机，并提供坐姿下能瞄准的目标。 */
export function createSeating(
  { camera, frame }: Pick<CabinView, 'camera' | 'frame'>,
  windows: readonly ActionTarget[],
  sideTable: ActionTarget,
) {
  const standingPosition = new Vector3()
  const gaze = new Quaternion()
  let current: SimulationState['seat'] = null
  const seatedTargets = [
    sideTable,
    // 窗栓会随窗扇向外移动，坐下后可从椅子上瞄准窗栓或窗框。
    ...windows.map((window) => ({ ...window, reach: 4.65 })),
  ]

  return {
    seatedTargets,
    /** 起身时回到入座前的位置，保留转头后的朝向。 */
    setSeat(next: SimulationState['seat']) {
      if (next === current) return
      if (!current) standingPosition.copy(camera.position)
      current = next
      if (next === 'chair') {
        frame('seat')
      } else if (next === 'bench') {
        // 靠墙的一端放了毯子，从旁边的空位看向海湾。
        camera.position.set(-2.04, 1.09, 2.48)
        camera.lookAt(-.45, 1.34, -2.6)
      } else {
        gaze.copy(camera.quaternion)
        frame('entry')
        camera.position.copy(standingPosition)
        camera.quaternion.copy(gaze)
      }
    },
  }
}
