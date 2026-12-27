import { Box3, Vector3, type Vector3Like } from 'three'

/** 标出挡住玩家或视线的一段几何范围。 */
export interface CabinCollider {
  /** 场景中用来区分家具、墙面与目标本身的名称。 */
  readonly name: string
  /** 以米为单位的世界坐标范围。 */
  readonly bounds: Box3
}

/** 从场景清单读取的碰撞范围。 */
interface ColliderRecord {
  /** 场景中的墙面或家具名称。 */
  readonly name: string
  /** 范围下角的世界坐标，依次为 X、Y、Z。 */
  readonly min: readonly number[]
  /** 范围上角的世界坐标，依次为 X、Y、Z。 */
  readonly max: readonly number[]
}

export const PLAYER_RADIUS = 0.23

/** 将场景清单转换为行走与瞄准共用的碰撞范围。 */
export function readColliders(records: readonly ColliderRecord[]): CabinCollider[] {
  return records.map(({ name, min, max }) => ({
    name,
    bounds: new Box3(new Vector3().fromArray(min), new Vector3().fromArray(max)),
  }))
}

/** 沿一个地面轴扫描玩家的圆形占地，返回遇到障碍前能到达的坐标。 */
function sweepAxis(
  from: number,
  amount: number,
  fixed: number,
  axis: 'x' | 'z',
  eyeY: number,
  colliders: readonly CabinCollider[],
): number {
  const crossAxis = axis === 'x' ? 'z' : 'x'
  let end = from + amount
  for (const { bounds } of colliders) {
    if (bounds.min.y >= eyeY + 0.16 || bounds.max.y <= 0.03) continue
    const gap = Math.max(bounds.min[crossAxis] - fixed, fixed - bounds.max[crossAxis], 0)
    if (gap >= PLAYER_RADIUS - 1e-8) continue
    // 贴着拐角时只留出圆在这一侧的宽度，斜走也能沿家具边缘滑动。
    const padding = Math.sqrt(PLAYER_RADIUS ** 2 - gap ** 2)
    const near = bounds.min[axis] - padding
    const far = bounds.max[axis] + padding
    if (amount > 0 && from <= near + 1e-8) end = Math.min(end, Math.max(from, near))
    if (amount < 0 && from >= far - 1e-8) end = Math.max(end, Math.min(from, far))
  }
  return end
}

/** 沿地面移动相机并返回实际走过的距离，供脚步声使用。 */
export function walk(
  position: Vector3,
  offset: Vector3Like,
  colliders: readonly CabinCollider[],
): number {
  const { x, y, z } = position
  position.x = sweepAxis(x, offset.x, z, 'x', y, colliders)
  position.z = sweepAxis(z, offset.z, position.x, 'z', y, colliders)
  return Math.hypot(position.x - x, position.z - z)
}
