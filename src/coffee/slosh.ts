import { MathUtils, Mesh, Quaternion, Vector2, Vector3, type Object3D } from 'three'

const RADIUS = .055
const STRIDE = 1.54

/** 用杯子的水平速度变化激发液面波动。杯壁和气泡取同一处的波高。 */
export function createSlosh(cup: Object3D, liquid: Object3D) {
  const surfaces = liquid.children.filter(child => child instanceof Mesh).map(mesh => {
    const position = mesh.geometry.getAttribute('position')
    const rest = new Float32Array(position.count)
    for (let i = 0; i < position.count; i++) rest[i] = position.getY(i)
    return { position, rest, geometry: mesh.geometry }
  })
  const last = new Vector2()
  const velocity = new Vector2()
  const speed = new Vector2()
  const slope = new Vector2()
  const rate = new Vector2()
  const up = new Vector3()
  const inverse = new Quaternion()
  let phase = 0
  let active = false
  let moving = false

  /** 把世界坐标中的水平面转入杯内。保留杯沿的弯月面和泡沫厚度。 */
  function deform(xSlope: number, zSlope: number, ripple: number) {
    for (const { geometry, position, rest } of surfaces) {
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i)
        const z = position.getZ(i)
        const radial = (x*x + z*z) / (RADIUS * RADIUS)
        const tilt = (x*xSlope + z*zSlope) * (1.35 - .35 * radial)
        // 波从杯壁折回时中心和外缘反向运动。
        position.setY(i, rest[i] + tilt + ripple * (1 - 2 * radial))
      }
      position.needsUpdate = true
      geometry.computeVertexNormals()
    }
  }

  /** 按实际位移推算步频，停步后让余波衰减。放下杯子时清除手持动作。 */
  return (held: boolean, dt: number) => {
    const { x, z } = cup.position
    if (!held || !active) {
      if (moving) deform(0, 0, 0)
      last.set(x, z)
      velocity.set(0, 0)
      slope.set(0, 0)
      rate.set(0, 0)
      moving = false
      active = held
      phase = 0
      return
    }
    if (dt <= 0) return
    speed.set(x, z).sub(last).divideScalar(dt).clampLength(0, 2.25)
    last.set(x, z)
    const travel = speed.length()
    phase += Math.PI * 2 * travel * dt / STRIDE
    rate.addScaledVector(velocity, 5.6).addScaledVector(speed, -5.6)
    velocity.copy(speed)

    // 水平直行也有落脚冲击。用小步积分，避免低帧率下弹簧发散。
    const steps = Math.ceil(dt * 120)
    const h = dt / steps
    const step = Math.min(1, travel / 1.72)
    for (let i = 0; i < steps; i++) {
      rate.addScaledVector(slope, -310 * h)
      rate.x += h * step * (speed.x * 12 * Math.sin(phase * 2) + speed.y * 9 * Math.cos(phase))
      rate.y += h * step * (speed.y * 12 * Math.sin(phase * 2) - speed.x * 9 * Math.cos(phase))
      rate.multiplyScalar(Math.exp(-6.1 * h))
      slope.addScaledVector(rate, h).clampLength(0, .212)
    }

    up.set(-slope.x, 1, -slope.y).applyQuaternion(inverse.copy(cup.quaternion).invert())
    // 举杯时既要避开杯沿，也要让低处的液面留在杯底以上。
    const clearance = Math.min(.117 - liquid.position.y, liquid.position.y - .013)
    const limit = MathUtils.clamp(clearance / RADIUS, 0, .61)
    const scale = Math.min(1 / Math.max(.2, up.y), limit / Math.max(.0001, Math.hypot(up.x, up.z)))
    const ripple = .0005 * step * Math.sin(phase * 4) + .00035 * (rate.x + rate.y)
    if (Math.abs(up.x) + Math.abs(up.z) + Math.abs(ripple) * 500 < .0003 && travel < .001) {
      if (moving) deform(0, 0, 0)
      moving = false
      return
    }
    deform(-up.x * scale, -up.z * scale, MathUtils.clamp(ripple, -.0014, .0014))
    moving = true
  }
}
