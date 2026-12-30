import { MathUtils, type Object3D, type Uniform } from 'three'
import { LOG_BURN_TICKS } from '../simulation/state.ts'

/** 一根柴的网格与整根共用的燃烧进度。 */
interface Billet {
  /** 原点在锯口中心的木段。 */
  log: Object3D
  /** 0 表示干木，1 表示烧尽。 */
  burn: Uniform<number>
}

/** 按添柴顺序烧掉木柴。旁边的柴随火预热，轮到它时从当前炭化程度开始烧。 */
export function createFuelStack(pieces: Billet[]) {
  const queue: Billet[] = []
  const rest = pieces.map(({ log }) => log.position.y)
  const long = pieces[0].log
  long.rotation.reorder('YXZ')
  const pitch = long.rotation.z
  let previous = 0

  return (count: number, ticks: number) => {
    // 添柴动画结束和旧柴烧尽可能发生在同一帧。此时数量相同，燃烧步数会回到起点。
    const consumed = Math.max(queue.length - count, ticks < previous ? 1 : 0)
    if (consumed > 0) {
      for (const piece of queue.splice(0, consumed)) piece.burn.value = 0
      previous = 0
    }
    const elapsed = Math.max(0, ticks - previous)
    // 新添的柴从入炉这一刻开始计时，已有的柴才计入两帧之间的预热。
    for (let i = 1; i < queue.length; i++) {
      const burn = queue[i].burn
      burn.value = Math.min(.42, burn.value + elapsed * .34 / LOG_BURN_TICKS)
    }
    for (const piece of pieces) {
      if (queue.length >= count) break
      if (!queue.includes(piece)) queue.push(piece)
    }
    if (queue.length && elapsed > 0) {
      const oldest = queue[0].burn
      oldest.value += (1 - oldest.value) * elapsed / (LOG_BURN_TICKS - previous)
    }
    previous = ticks
    let tilt = 0
    for (let i = 0; i < pieces.length; i++) {
      const { log, burn } = pieces[i]
      log.visible = queue.includes(pieces[i])
      const collapse = MathUtils.smoothstep(burn.value, .85, 1)
      if (log === long) tilt = pitch * (1 - collapse)
      const thickness = 1 - .21 * burn.value - .72 * collapse
      log.scale.set(1 - .08 * collapse, thickness, thickness)
      log.position.y = .601 + (rest[i] - .601) * thickness - .065 * collapse
    }
    // 支撑柴烧塌后，长柴的右端跟着沉到炉排上。
    const support = pieces[1].log
    long.rotation.z = support.visible ? tilt * support.scale.y : 0
  }
}
