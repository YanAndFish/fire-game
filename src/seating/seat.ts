import { Vector3, type PerspectiveCamera } from 'three'
import plan from '../view/cabin.json' with { type: 'json' }
import type { ActionSelection, ActionTarget } from '../world/actions.ts'

/** 坐下后可随时触发的动作，不需要移动准星。 */
export const seatedActions = {
  drink: { target: 'HeldCup', action: 'drink' },
  stand: { target: 'Seat', action: 'stand' },
} satisfies Record<string, ActionSelection>

/** 坐姿时瞄准射线从椅内出发。 */
export const SEAT_COLLIDER = 'Chair'

/** 在坐姿与站姿之间切换相机，并提供坐姿下能瞄准的目标。 */
export function createSeating(camera: PerspectiveCamera, window: ActionTarget, sideTable: ActionTarget) {
  const standingPosition = new Vector3()
  let standingFov = camera.fov
  let seated = false
  const seatedTargets = [
    sideTable,
    // 座位和窗栓相隔约 3.25 米。坐姿允许遥开窗，但仍要看向窗栓。
    { ...window, reach: 4.65 },
  ]

  return {
    seatedTargets,
    /** 入座时看向窗角和炉火。起身时回到坐下前站立的位置。 */
    setSeated(next: boolean) {
      if (next === seated) return
      seated = next
      if (next) {
        standingPosition.copy(camera.position)
        standingFov = camera.fov
        camera.position.fromArray(plan.cameras.seat.position)
        camera.lookAt(0.12, 0.75, -1.65)
        camera.fov = 68
      } else {
        camera.position.copy(standingPosition)
        camera.fov = standingFov
      }
      camera.updateProjectionMatrix()
    },
  }
}
