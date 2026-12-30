/** 炉火在当前帧需要的渲染参数。 */
interface FireFrame {
  /** 炉外暖光相对稳定燃烧时的亮度。 */
  light: number
  /** 火舌的高度和亮度系数。 */
  flame: number
  /** 炭缝的发光强度。 */
  ember: number
}

/** 几股气流在不同时间达到峰值，炭床的温度比火苗慢半拍。 */
export function fireFrame(strength: number, seconds: number): FireFrame {
  const t = seconds
  const swell = .21 * Math.sin(1.48 * t) + .13 * Math.sin(2.37 * t + .83) + .09 * Math.sin(.76 * t)
  const flutter = .048 * Math.sin(9.7 * t) + .036 * Math.sin(16.2 * t + 2 * swell)
  return {
    light: strength * (.92 + swell + flutter),
    flame: Math.sqrt(strength) * (.93 + .56 * swell + flutter),
    ember: strength * (.91 + .085 * Math.sin(1.48 * t - .8) + .045 * Math.sin(2.37 * t - .31)),
  }
}
