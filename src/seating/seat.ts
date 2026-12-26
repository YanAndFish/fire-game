import { Quaternion, Vector3 } from 'three'
import type { CabinView } from '../view/cabin.ts'
import type { ActionSelection, ActionTarget } from '../world/actions.ts'

/** 坐下后可随时触发的动作，不需要移动准星。 */
export const seatedActions = {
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
  let seated = false
  const seatedTargets = [
    sideTable,
    // 窗栓会随窗扇向外移动，坐下后可从椅子上瞄准窗栓或窗框。
    ...windows.map((window) => ({ ...window, reach: 4.65 })),
  ]

  return {
    seatedTargets,
    /** 入座时看向海湾。起身时回到入座前的位置，保留转头后的朝向。 */
    setSeated(next: boolean) {
      if (next === seated) return
      seated = next
      if (next) {
        standingPosition.copy(camera.position)
        frame('seat')
      } else {
        gaze.copy(camera.quaternion)
        frame('entry')
        camera.position.copy(standingPosition)
        camera.quaternion.copy(gaze)
      }
    },
  }
}
