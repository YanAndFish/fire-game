import { BufferAttribute, DynamicDrawUsage, MathUtils, Mesh, MeshStandardMaterial, RingGeometry, type Object3D, type Texture } from 'three'
import { BREW_ML } from '../simulation/state.ts'

const RINGS = 30
const SEGMENTS = 72

/** 在铜壶内壁之间铺一圈圈水面。接水时让涟漪从水柱落点向壶壁扩散。 */
export function createKettleWater(kettle: Object3D, reflection: Texture | null) {
  const geometry = new RingGeometry(0, 1, SEGMENTS, RINGS).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position') as BufferAttribute
  position.setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(position.count * 3), 3)
  geometry.setAttribute('color', colors)
  const material = new MeshStandardMaterial({
    vertexColors: true, roughness: .075, transparent: true, depthWrite: false, opacity: .72,
    envMap: reflection, envMapIntensity: 3.4,
  })
  // 房间反射贴图里看不到手上的铜壶。沿反射方向补上近处壶口的亮边。
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 pool;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      pool = normalize(mat3(modelMatrix)[0]).xz * position.x + normalize(mat3(modelMatrix)[2]).xz * position.z;
    `)
    shader.fragmentShader = 'varying vec2 pool;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 eye = normalize(vViewPosition);
      vec3 ray = transformDirectionByInverseViewMatrix(reflect(-eye, normal), viewMatrix);
      vec2 offset = pool + ray.xz * .42;
      float edge = length(offset);
      float lip = 1.0 - smoothstep(.005, .034, abs(edge - .88));
      float sheen = 1.0 - smoothstep(.05, .17, abs(ray.y - .8));
      outgoingLight += vec3(.044, .113, .151) * (.35 + .39 * sheen);
      outgoingLight += vec3(.56, .38, .19) * lip * (.22 + .78 * sheen);
      #include <opaque_fragment>
    `)
  }
  const surface = new Mesh(geometry, material)
  surface.name = 'KettleWater'
  surface.visible = false
  surface.scale.set(.1, 1, .1)
  surface.position.y = .009
  surface.layers.enable(1)
  kettle.add(surface)

  return {
    /** 返回壶内水位，供水柱确定终点。水量按每次手冲所需的一壶水换算。 */
    update(ml: number, open: boolean, running: boolean, heat: number, time: number) {
      surface.visible = open && ml > 0
      const fraction = MathUtils.clamp(ml / BREW_ML, 0, 1)
      // 壶身向上收窄。同样一份水在靠近壶口时会升得更高。
      const height = .009 + .155 * fraction * (.73 + .27 * fraction)
      if (!surface.visible) return height
      const radius = height < .024
        ? MathUtils.lerp(.10, .106, (height - .009) / .015)
        : .106 - (height - .024) * .033 / .152
      surface.position.y = height
      surface.scale.set(radius, 1, radius)
      for (let row = 0; row <= RINGS; row++) {
        const r = row / RINGS
        const impact = running ? .004 * Math.sin(28 * r - time * 21) * (1 - r) - .006 * Math.exp(-r * r * 65) : 0
        const rim = .0022 * r ** 16
        const ring = .5 + .5 * Math.sin(36 * r - time * 17)
        const glint = (running ? .20 * ring * ring * (1 - r) : 0) + .45 * r ** 22
        for (let col = 0; col <= SEGMENTS; col++) {
          const index = row * (SEGMENTS + 1) + col
          const x = position.getX(index)
          const z = position.getZ(index)
          const wave = .6 * Math.sin(5 * x + 2.5 * z + time * 3.1)
            + .3 * Math.cos(6 * z - 4 * x - time * 2.4) + .24 * Math.sin(14 * r - time * 4.4)
          const simmer = heat * .0012 * Math.sin(x * 30 + time * 19) * Math.sin(z * 26 - time * 13)
          colors.setXYZ(index, .14 + glint, .39 + glint, .47 + glint)
          position.setY(index, rim + Math.min(1, 18 * fraction) * (impact + .0016 * wave + simmer))
        }
      }
      colors.needsUpdate = position.needsUpdate = true
      geometry.computeVertexNormals()
      return height
    },
    /** 卸下水面，释放几何体和材质。 */
    dispose() {
      surface.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}
