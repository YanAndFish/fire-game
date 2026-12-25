/** 炉火在当前帧需要的渲染参数。 */
interface FireFrame {
  /** 点光源相对旺火的亮度。0 表示灯光已熄灭。 */
  light: number
  /** 火焰相对旺火的可见程度，用于控制火焰贴图透明度。 */
  flame: number
  /** 柴下余烬相对旺火的发光强度。0 表示余烬已暗。 */
  ember: number
}

/** 将 0 到 1 的火势与经过的秒数转换为当前帧的光、火焰和灰烬亮度。 */
export function fireFrame(strength: number, seconds: number): FireFrame {
  const flicker = 0.88 + 0.07 * Math.sin(seconds * 9) + 0.05 * Math.sin(seconds * 17.3)
  return {
    light: strength * flicker,
    flame: Math.sqrt(strength) * (0.9 + 0.1 * Math.sin(seconds * 12.8)),
    ember: strength * (0.94 + 0.06 * Math.cos(seconds * 4.5)),
  }
}
