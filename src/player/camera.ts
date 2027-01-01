import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { walk, type CabinCollider } from '../world/collision.ts'

const LOOK_RADIANS_PER_PIXEL = 0.003
const WALK_METERS_PER_SECOND = 1.72
const MAX_PITCH = Math.PI * 0.455

/** 让相机按第一人称方式转头和行走。 */
export function createPlayerCamera(camera: PerspectiveCamera, colliders: readonly CabinCollider[]) {
  const offset = new Vector3()
  const up = new Vector3(0, 1, 0)
  camera.rotation.reorder('YXZ')
  let previousPitch: number | null = null

  return {
    /** 查看壶内时低头看向手中的壶。收起时回到查看前的俯仰角。 */
    inspect(active: boolean, dt: number) {
      if (active) previousPitch ??= camera.rotation.x
      if (previousPitch === null) return
      const target = active ? -1.15 : previousPitch
      camera.rotation.x = MathUtils.damp(camera.rotation.x, target, 14, dt)
      if (!active && Math.abs(camera.rotation.x - target) < .001) {
        camera.rotation.x = target
        previousPitch = null
      }
    },
    /** 转头时限制上下幅度，让地面保持水平。 */
    look(dx: number, dy: number) {
      if (previousPitch !== null) return
      camera.rotation.y -= dx * LOOK_RADIANS_PER_PIXEL
      const pitch = camera.rotation.x - dy * LOOK_RADIANS_PER_PIXEL
      camera.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch))
    },
    /** 根据朝向在地面上行走，返回实际移动的米数。 */
    move(sideways: number, forward: number, delta: number) {
      if (!sideways && !forward) return 0
      offset.set(sideways, 0, -forward).clampLength(0, 1)
      offset.multiplyScalar(WALK_METERS_PER_SECOND * delta).applyAxisAngle(up, camera.rotation.y)
      return walk(camera.position, offset, colliders)
    },
  }
}
