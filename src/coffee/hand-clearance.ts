import { Box3, MathUtils, Matrix4, Mesh, type Object3D, type PerspectiveCamera, Vector3 } from 'three'
import { SEAT_COLLIDER } from '../seating/seat.ts'
import plan from '../view/cabin.json' with { type: 'json' }
import { readColliders } from '../world/collision.ts'

const AXES = ['x', 'y', 'z'] as const
const SURFACE_GAP = 0.015
const colliders = readColliders(plan.colliders)
for (const collider of colliders) collider.bounds.expandByScalar(SURFACE_GAP)
// 坐姿相机位于椅子的行走范围内，手里的杯子只需要越过两边的扶手。
const seatedChair = colliders.find(({ name }) => name === SEAT_COLLIDER)!.bounds.clone()
seatedChair.max.y = 0.73 + SURFACE_GAP

/** 杯柄越过右扶手后再放低杯子。坐姿下的边桌位于椅子右侧。 */
export function lowerCupOverArmrest(cup: Object3D, table: Vector3) {
  const handleReach = 0.115
  const progress = MathUtils.smoothstep(cup.position.x, seatedChair.max.x + handleReach, table.x)
  const height = MathUtils.lerp(seatedChair.max.y, table.y, progress)
  cup.position.y = Math.max(cup.position.y, height)
}

/** 读取器具在自身坐标系内的范围，包括壶嘴、杯柄和盖子。 */
function readBounds(prop: Object3D): Box3 {
  prop.updateWorldMatrix(true, true)
  const inverse = prop.matrixWorld.clone().invert()
  const localMatrix = new Matrix4()
  const bounds = new Box3()
  const partBounds = new Box3()
  prop.traverse((part) => {
    if (!(part instanceof Mesh)) return
    if (!part.geometry.boundingBox) part.geometry.computeBoundingBox()
    localMatrix.multiplyMatrices(inverse, part.matrixWorld)
    bounds.union(partBounds.copy(part.geometry.boundingBox!).applyMatrix4(localMatrix))
  })
  return bounds
}

/** 从眼睛开始放大器具范围，返回首次碰到障碍时的比例。 */
function firstContact(offsets: Box3, eye: Vector3, obstacle: Box3, limit: number): number {
  let enter = 0
  let exit = limit
  for (const axis of AXES) {
    const near = obstacle.min[axis] - eye[axis]
    const far = obstacle.max[axis] - eye[axis]
    const lower = offsets.min[axis]
    const upper = offsets.max[axis]
    if ((near > 0 && upper <= 0) || (far < 0 && lower >= 0)) return limit
    // 两个边界都随比例线性移动，三个轴重叠时才算接触。
    if (near > 0) enter = Math.max(enter, near / upper)
    else if (upper < 0) exit = Math.min(exit, near / upper)
    if (far < 0) enter = Math.max(enter, far / lower)
    else if (lower > 0) exit = Math.min(exit, far / lower)
    if (enter > exit) return limit
  }
  return enter
}

/** 手持器具接近障碍时，按同一比例缩短距离和缩小模型，维持画面中的大小。 */
export function createHandClearance(prop: Object3D, camera: PerspectiveCamera) {
  const localBounds = readBounds(prop)
  const offsets = new Box3()
  const eye = new Vector3()
  const shift = new Vector3()

  return (seated: boolean) => {
    if (localBounds.isEmpty()) return
    prop.updateWorldMatrix(true, false)
    camera.getWorldPosition(eye)
    offsets.copy(localBounds).applyMatrix4(prop.matrixWorld).translate(shift.copy(eye).negate())

    let fraction = 1
    for (const { name, bounds } of colliders) {
      const obstacle = seated && name === SEAT_COLLIDER ? seatedChair : bounds
      fraction = firstContact(offsets, eye, obstacle, fraction)
    }
    if (fraction < 1) {
      prop.parent?.worldToLocal(eye)
      prop.position.lerp(eye, 1 - fraction)
      prop.scale.multiplyScalar(fraction)
    }
  }
}
