import { Vector3, type PerspectiveCamera } from 'three'
import { walk, type CabinCollider } from '../world/collision.ts'

const LOOK_RADIANS_PER_PIXEL = 0.003
const WALK_METERS_PER_SECOND = 1.72
const MAX_PITCH = Math.PI * 0.455

/** 让相机按第一人称方式转头和行走。 */
export function createPlayerCamera(camera: PerspectiveCamera, colliders: readonly CabinCollider[]) {
  const offset = new Vector3()
  const up = new Vector3(0, 1, 0)
  camera.rotation.reorder('YXZ')

  return {
    /** 转头时限制上下幅度，让地面保持水平。 */
    look(dx: number, dy: number) {
      camera.rotation.y -= dx * LOOK_RADIANS_PER_PIXEL
      const pitch = camera.rotation.x - dy * LOOK_RADIANS_PER_PIXEL
      camera.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch))
    },
    /** 根据朝向在地面上行走，返回实际移动的米数。 */
    move(sideways: number, forward: number, delta: number) {
      if (!sideways && !forward) return 0
      offset.set(sideways, 0, -forward).normalize()
      offset.multiplyScalar(WALK_METERS_PER_SECOND * delta).applyAxisAngle(up, camera.rotation.y)
      return walk(camera.position, offset, colliders)
    },
  }
}
