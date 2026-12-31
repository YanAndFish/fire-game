import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, MathUtils, Mesh, MeshStandardMaterial,
  RGBAFormat, Scene, Sprite, SpriteMaterial, Vector3,
} from 'three'

/** 按起泡器和壶嘴的内径绘制两种水流。 */
export function createWaterStream(scene: Scene) {
  const sides = 24
  const segments = 44
  const vertices = new Float32Array((segments + 1) * sides * 3)
  const triangles: number[] = []
  for (let row = 0; row < segments; row++) {
    for (let side = 0; side < sides; side++) {
      const a = row * sides + side
      const b = row * sides + (side + 1) % sides
      triangles.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(vertices, 3)
  geometry.setAttribute('position', position)
  const color = new BufferAttribute(new Float32Array(vertices.length), 3)
  geometry.setAttribute('color', color)
  geometry.setIndex(triangles)

  const material = new MeshStandardMaterial({
    vertexColors: true, roughness: .072, transparent: true, depthWrite: false,
    envMap: scene.environment, envMapIntensity: 2.34,
  })
  const stream = new Mesh(geometry, material)
  stream.frustumCulled = false
  stream.visible = false
  scene.add(stream)

  return {
    /** 更新水流形状。向下时逐渐收细，细微的粗细变化会沿水流向下移动。 */
    draw(start: Vector3, end: Vector3, time: number, fromTap: boolean, draining = false) {
      stream.visible = true
      material.opacity = fromTap ? .72 : draining ? .71 : .38
      material.emissive.setHex(fromTap || draining ? 0x364449 : 0)
      const fall = Math.max(0, start.y - end.y)
      for (let row = 0; row <= segments; row++) {
        const t = row / segments
        // 下落时水速增大，截面积随之减小。水面的小波纹沿流向移动。
        const wave = 31 * t - 17 * time
        const radius = fromTap
          ? .0119 / (1 + 2 * 9.81 * fall * t / 2.25) ** .25
          : (draining ? .0046 : .0029) / Math.sqrt(1 + 1.82 * t) * (1 + .063 * Math.sin(wave) + .034 * Math.sin(1.8 * wave))
        const ripple = .00035 * Math.sin(t * Math.PI)
        for (let side = 0; side < sides; side++) {
          const angle = side * Math.PI * 2 / sides
          const index = row * sides + side
          // 滤网上的小股水流夹着气泡，亮纹随水向下走。
          const strand = Math.sin(7 * angle + .54 * Math.sin(wave + 2 * angle))
          const foam = .58 + .19 * strand + .13 * Math.sin(wave * 1.6 + angle * 3)
          const r = fromTap ? radius * (1 + .045 * strand + t * .055 * Math.sin(wave + angle * 3)) : radius
          if (fromTap || draining) color.setXYZ(index, .72 * foam, .94 * foam, foam)
          else color.setXYZ(index, .122, .227, .270)
          position.setXYZ(index,
            MathUtils.lerp(start.x, end.x, t) + r * Math.cos(angle) + ripple * Math.sin(wave * .53),
            MathUtils.lerp(start.y, end.y, fromTap ? t : t ** 1.42),
            MathUtils.lerp(start.z, end.z, t) + r * Math.sin(angle) + ripple * Math.cos(wave * .68))
        }
      }
      color.needsUpdate = true
      position.needsUpdate = true
      geometry.computeVertexNormals()
    },
    /** 隐藏当前水流。 */
    hide() { stream.visible = false },
    /** 移除水流并释放网格和材质。 */
    dispose() {
      stream.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}

/** 创建用于壶盖、滤杯和陶杯的蒸汽。 */
export function createSteam(scene: Scene) {
  const size = 32
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1
      const v = (y + 0.5) / size * 2 - 1
      const density = Math.max(0, 1 - u * u - v * v) ** 2
      const i = (y * size + x) * 4
      pixels.set([255, 255, 255, 255 * density * (0.8 + 0.2 * Math.cos(7 * u + 5 * v))], i)
    }
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true

  const plumes = [0, 1, 2].map(() => Array.from({ length: 6 }, () => {
    const sprite = new Sprite(new SpriteMaterial({
      map: texture, color: '#d7e0dd', transparent: true, depthWrite: false,
    }))
    sprite.visible = false
    scene.add(sprite)
    return sprite
  }))
  return {
    /** 在给定位置更新蒸汽。强度为 0 时隐藏整簇蒸汽。 */
    draw(plume: number, origin: Vector3, seconds: number, intensity: number, draft: number) {
      for (const [i, sprite] of plumes[plume].entries()) {
        sprite.visible = intensity > 0.01
        if (!sprite.visible) continue
        const life = (seconds * 0.76 + i / 6) % 1
        const fade = Math.sin(Math.PI * life)
        const curl = 0.025 * life * Math.sin(i * 2.4 + seconds + life * 4)
        sprite.position.set(origin.x + curl + 0.11 * draft * life,
          origin.y + 0.015 + life * (0.19 + intensity * 0.13),
          origin.z + 0.01 * Math.cos(i * 4) + 0.055 * draft * life)
        sprite.scale.set(0.038 + 0.123 * life, 0.058 + 0.17 * life, 1)
        sprite.material.opacity = 0.24 * intensity * fade * fade
        sprite.material.rotation = curl * 15
      }
    },
    /** 移除蒸汽并释放共用贴图和各自的材质。 */
    dispose() {
      for (const sprite of plumes.flat()) {
        sprite.removeFromParent()
        sprite.material.dispose()
      }
      texture.dispose()
    },
  }
}
