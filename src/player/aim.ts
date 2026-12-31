import { type Box3, Ray, Vector3 } from 'three'
import type { CabinCollider } from '../world/collision.ts'

export const INTERACTION_REACH = 1.85

/** 能被鼠标或准星指向的场景位置。 */
export interface AimTarget {
  /** 供提示与按住动作识别目标的唯一名称。 */
  readonly id: string
  /** 可操作部位的世界坐标。 */
  readonly position: Vector3
  /** 瞄准时允许从中心偏离的距离，单位为米。 */
  readonly radius: number
  /** 长椅和窗框按射线穿过的实际位置选取。省略时按中心和半径选取。 */
  readonly bounds?: Box3
  /** 最远操作距离，单位为米。省略时使用普通操作距离。 */
  readonly reach?: number
  /** 指向可操作侧的单位向量。省略时可以从任意侧操作。 */
  readonly normal?: Vector3
  /** 目标所在家具的碰撞体名称。家具本身可以包住操作点。 */
  readonly host?: string
  /** 在简化碰撞盒之外检查真实遮挡。省略时只检查碰撞盒。 */
  readonly isObscured?: (sight: Ray, distance: number) => boolean
}

/** 创建可复用的瞄准查询，返回正对射线且可以到达的目标。 */
export function createAimPicker(colliders: readonly CabinCollider[]) {
  const offset = new Vector3()
  const hit = new Vector3()
  const sight = new Ray()
  return <T extends AimTarget>(
    ray: Ray,
    targets: readonly T[],
    ignoredCollider?: string,
  ): T | null => {
    let closest: T | null = null
    let bestAngle = Infinity
    for (const target of targets) {
      const point = target.bounds ? ray.intersectBox(target.bounds, hit) : target.position
      if (!point) continue
      offset.subVectors(point, ray.origin)
      const distance = offset.length()
      const depth = offset.dot(ray.direction)
      if (depth <= 0 || distance > (target.reach ?? INTERACTION_REACH)) continue
      if (target.normal && offset.dot(target.normal) >= 0) continue
      const missSquared = target.bounds ? 0 : Math.max(0, distance ** 2 - depth ** 2)
      const angle = missSquared / depth ** 2
      if (missSquared > target.radius ** 2 || angle >= bestAngle) continue

      sight.origin.copy(ray.origin)
      sight.direction.copy(offset).divideScalar(distance)
      const obscured = colliders.some(({ name, bounds }) => {
        if (name === target.host || name === ignoredCollider) return false
        const intersection = sight.intersectBox(bounds, hit)
        return intersection !== null && intersection.distanceToSquared(ray.origin) < distance ** 2 - 1e-6
      })
      if (obscured || target.isObscured?.(sight, distance)) continue
      closest = target
      bestAngle = angle
    }
    return closest
  }
}
