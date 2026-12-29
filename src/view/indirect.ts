import { Data3DTexture, FileLoader, HalfFloatType, LinearFilter } from 'three'
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js'
import plan from './cabin.json'

/** 加载固定灯照到墙面和家具后反弹的光。网格中心在地面上方半个屋高处。 */
export async function loadIndirect(url: string) {
  const [width, height, depth] = plan.indirect.size
  const [x, y, z] = plan.indirect.cells
  const buffer = await new FileLoader().setResponseType('arraybuffer').loadAsync(url)
  const layers = (z + 2) * 7
  if (typeof buffer === 'string' || buffer.byteLength !== x * y * layers * 8) {
    throw new Error('木屋光照文件与房间尺寸不符，请重新生成场景')
  }
  const grid = new LightProbeGridWebGL(width, height, depth, x, y, z)
  grid.position.y = height / 2
  grid.updateBoundingBox()
  const texture = new Data3DTexture(new Uint16Array(buffer), x, y, layers)
  texture.type = HalfFloatType
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  grid.texture = texture
  return grid
}
