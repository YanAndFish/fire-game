import { DynamicDrawUsage, MathUtils, type Mesh } from 'three'

/** 挂环和绑带固定在窗边。风压使上半幅鼓起，下面的自由边随气流卷动。 */
export function createCurtain(cloth: Mesh) {
  const { geometry } = cloth
  const position = geometry.getAttribute('position')
  const rest = position.clone()
  const weight = new Float32Array(position.count)
  const phase = new Float32Array(position.count)
  const hem = new Float32Array(position.count)
  if ('setUsage' in position) position.setUsage(DynamicDrawUsage)
  for (let i = 0; i < position.count; i++) {
    const drop = -rest.getY(i)
    const x = rest.getX(i)
    const upper = MathUtils.clamp((drop - .028) / 1.00, 0, 1)
    hem[i] = MathUtils.clamp((drop - 1.105) / .64, 0, 1)
    weight[i] = .53 * Math.sin(upper * Math.PI) ** 2 + hem[i] ** 1.45
    phase[i] = drop * 5.1 - x * 6.4 + rest.getZ(i) * 3
  }
  geometry.computeBoundingSphere()
  geometry.boundingSphere!.radius += .26
  let atRest = true

  /** 按窗扇实际开度施加风压。关严时恢复每个顶点的静止位置。 */
  return (seconds: number, opening: number, draft: number) => {
    const wind = opening * (.57 + .43 * draft)
    if (wind === 0 && atRest) return
    atRest = wind === 0
    const gust = .68 + .22 * Math.sin(seconds * 1.86) + .10 * Math.sin(seconds * 3.71)
    for (let i = 0; i < position.count; i++) {
      const x = rest.getX(i)
      const y = rest.getY(i)
      const z = rest.getZ(i)
      const pressure = weight[i] * wind
      const curl = Math.sin(seconds * 4.6 - phase[i])
      const wave = Math.sin(seconds * 2.93 - phase[i] * .75 - x * 4)
      const depth = pressure * (.168 * gust + .041 * wave + .019 * curl)
      const lift = hem[i] * depth * depth / 1.16
      position.setXYZ(i, x + pressure * (.055 * gust + .034 * wave),
        y + lift + pressure * .008 * curl, z + depth)
    }
    position.needsUpdate = true
    geometry.computeVertexNormals()
  }
}
