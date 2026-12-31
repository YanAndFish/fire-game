import {
  BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, LinearFilter, LinearMipmapLinearFilter,
  MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry, Points, RepeatWrapping, ShaderMaterial, type Object3D,
} from 'three'

const CAPACITY = 320

/** 在木屋的水平面上记录积雪。范围和积雪厚度都以米为单位。 */
function createSnowpack(
  parent: Object3D, random: () => number, name: string, y: number,
  left: number, right: number, back: number, front: number, cell: number, limit: number,
) {
  const width = right - left
  const depth = front - back
  const cols = Math.ceil(width / cell)
  const rows = Math.ceil(depth / cell)
  const geometry = new PlaneGeometry(width, depth, cols, rows).rotateX(-Math.PI / 2)
  const position = geometry.getAttribute('position') as BufferAttribute
  const normal = geometry.getAttribute('normal') as BufferAttribute
  position.setUsage(DynamicDrawUsage)
  normal.setUsage(DynamicDrawUsage)
  const triangles = geometry.index!.setUsage(DynamicDrawUsage)
  const stride = cols + 1
  const mass = new Float32Array(position.count)
  const heights = new Float32Array(position.count)
  const caps = new Float32Array(position.count)
  for (let i = 0; i < caps.length; i++) {
    // 消除旋转平面产生的高度误差，让未落雪的顶点恰好贴在平面上。
    position.setY(i, 0)
    const z = position.getZ(i) + back + depth / 2
    // 窗扇下的雪会被压实。靠屋内的部分可以在窗框外沿堆高。
    const edge = name === 'FrameSnow' ? MathUtils.smoothstep(z, -2.902, -2.89) * .008 : 0
    caps[i] = (limit + edge) * (.94 + .06 * Math.sin(i * 12.9898))
  }
  const tint = new BufferAttribute(new Float32Array(position.count * 4), 4).setUsage(DynamicDrawUsage)
  geometry.setAttribute('color', tint)

  // 雪粒留在表面坐标上，稀薄处能从颗粒之间看到木纹。
  const pixels = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    const value = 191 + random() * 64
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value
    pixels[i + 3] = 193 + random() * 62
  }
  const grain = new DataTexture(pixels, 128, 128)
  grain.wrapS = grain.wrapT = RepeatWrapping
  grain.generateMipmaps = true
  grain.minFilter = LinearMipmapLinearFilter
  grain.magFilter = LinearFilter
  grain.repeat.set(width / .24, depth / .24)
  grain.needsUpdate = true
  const material = new MeshStandardMaterial({
    map: grain, roughness: .86, transparent: true, vertexColors: true, alphaTest: .12,
  })
  const cover = new Mesh(geometry, material)
  cover.position.set(left + width / 2, y + .0008, back + depth / 2)
  cover.name = name
  cover.layers.enable(1)
  cover.receiveShadow = true
  cover.visible = false
  parent.add(cover)
  // 记录每行有雪的范围。厚度计算还需要落点四周的一圈格子。
  const start = new Int32Array(rows + 1).fill(cols)
  const end = new Int32Array(rows + 1)

  /** 将落点相邻的列纳入这一行的重算范围。 */
  function include(row: number, col: number) {
    if (row <= 0 || row >= rows) return
    start[row] = Math.min(start[row], Math.max(1, col - 1))
    end[row] = Math.max(end[row], Math.min(cols - 1, col + 1))
  }

  /** 视线离开雪面时显卡可能跳过上传，合并这段时间内改过的顶点。 */
  function upload(attribute: BufferAttribute, first: number, last: number) {
    const pending = attribute.updateRanges[0]
    const from = Math.min(first * attribute.itemSize, pending?.start ?? Infinity)
    const to = Math.max((last + 1) * attribute.itemSize, pending ? pending.start + pending.count : 0)
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(from, to - from)
    attribute.needsUpdate = true
  }

  /** 将紧邻雪团的三角形写到索引开头。没有积雪的地面无需逐帧绘制。 */
  function rebuild() {
    let count = 0
    for (let row = 0; row < rows; row++) {
      const first = row * stride + Math.min(start[row], start[row + 1]) - 1
      const last = row * stride + Math.max(end[row], end[row + 1])
      for (let a = first; a <= last; a++) {
        const b = a + stride
        if (!(heights[a] || heights[a + 1] || heights[b] || heights[b + 1])) continue
        triangles.setXYZ(count, a, b, a + 1)
        triangles.setXYZ(count + 3, b, b + 1, a + 1)
        count += 6
      }
    }
    geometry.setDrawRange(0, count)
    cover.visible = count > 0
    triangles.clearUpdateRanges()
    triangles.addUpdateRange(0, count)
    triangles.needsUpdate = true
    let first = heights.length
    let last = -1
    for (let row = 1; row < rows; row++) {
      if (end[row] < start[row]) continue
      const from = row * stride + start[row]
      const to = row * stride + end[row]
      first = Math.min(first, from)
      last = to
      let empty = true
      for (let i = from; i <= to; i++) {
        if (mass[i] || heights[i]) empty = false
        updateVertex(i)
      }
      if (empty) {
        start[row] = cols
        end[row] = 0
      }
    }
    if (last < first) return
    upload(tint, first, last)
    upload(normal, first, last)
    upload(position, first, last)
  }

  /** 用邻点的高度差计算雪面的倾斜方向和阴影。 */
  function updateVertex(i: number) {
    const h = heights[i]
    position.setY(i, h)
    if (!h) {
      tint.setXYZW(i, .14, .20, .28, 0)
      normal.setXYZ(i, 0, 1, 0)
      return
    }
    const dx = heights[i - 1] - heights[i + 1]
    const dz = heights[i - stride] - heights[i + stride]
    const length = Math.sqrt(dx * dx + 4 * cell * cell + dz * dz)
    normal.setXYZ(i, dx / length, 2 * cell / length, dz / length)
    // 雪脚和雪团之间的凹处接到的天光较少。
    const valley = heights[i - 1] + heights[i + 1] + heights[i - stride] + heights[i + stride] - 4 * h
    const shade = (.29 + .71 * Math.min(1, h / .005)) * (1 - .35 * MathUtils.clamp(valley / cell, 0, 1))
    tint.setXYZW(i, shade * .81, shade * .91, shade, Math.min(1.35, h * 1400))
  }

  let elapsed = 0
  let melting = 0
  let dirty = false

  return {
    cover,
    y,
    /** 返回雪花是否落在这块表面。重叠处的雪会堆高。 */
    land(x: number, z: number, size: number) {
      if (x < left || x > right || z < back || z > front) return false
      const col = (x - left) / width * cols
      const row = (z - back) / depth * rows
      // 较大的雪团在落点附近碎开，顺着气流拖出不对称的尾部。
      const radius = (.008 + .030 * size) / cell
      const drift = .24 + .11 * Math.sin(x * 13 + z * 9)
      const lean = .30 * Math.sin(z * 16 - x * 5)
      for (let j = Math.ceil(row - radius); j <= row + radius * 1.55; j++) {
        for (let i = Math.ceil(col - radius * 1.3); i <= col + radius * 1.3; i++) {
          if (i <= 0 || i >= cols || j <= 0 || j >= rows) continue
          const dz = (j - row) / radius
          const dx = (i - col) / radius - lean * dz
          const weight = 1 - (dx * dx * 1.22 + dz * dz / (1 + drift * dz)) + .17 * Math.sin(i * 4.13 + j * 2.95)
          if (weight <= 0) continue
          // 豆罐、手磨和灯座挡住台面。落在器具上的雪也不能穿过桌面。
          if (name === 'CounterSnow') {
            const px = left + width * i / cols
            const pz = back + depth * j / rows
            if (Math.hypot(px + 2.85, pz + 1.5) < .079 || Math.hypot(px + 2.75, pz + 1.12) < .10
              || Math.hypot(px + 3.281, pz + 1.718) < .128) continue
          }
          include(j - 1, i)
          include(j, i)
          include(j + 1, i)
          const index = j * stride + i
          const amount = (.00068 + .00172 * size) * weight * (.64 + .72 * random())
          mass[index] = Math.min(.014, mass[index] + amount)
        }
      }
      dirty = true
      return true
    },
    /** 每帧按当前室温累计融化量，每秒最多重算十次表面法线。 */
    update(dt: number, roomC: number) {
      if (!dirty && !cover.visible) return
      elapsed += dt
      melting += dt * Math.max(0, roomC) ** 1.5 * .0000019
      if (elapsed < .1) return
      if (melting > 0) {
        for (let j = 1; j < rows; j++) {
          for (let i = j * stride + start[j]; i <= j * stride + end[j]; i++) {
            mass[i] = Math.max(0, mass[i] - melting)
          }
        }
      }
      // 新雪蓬松，多次堆积后逐渐压实。相邻格子共享一部分厚度，让雪团表面连成圆弧。
      for (let j = 1; j < rows; j++) {
        for (let i = j * stride + start[j]; i <= j * stride + end[j]; i++) {
          const adjacent = mass[i - 1] + mass[i + 1] + mass[i - stride] + mass[i + stride]
          const fill = .6 * mass[i] + .1 * adjacent
          heights[i] = fill > .000025 ? caps[i] * (1 - Math.exp(-6.3 * fill / caps[i])) : 0
        }
      }
      rebuild()
      elapsed = melting = 0
      dirty = false
    },
  }
}

/** 从可开启的窗格向室内吹雪。飞行中的雪花在关窗后减速落地。 */
export function createWindowSnow(parent: Object3D, sash: Object3D) {
  let seed = 5129
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  // 按高度从上到下排列。窗框上方只有 4.5 毫米的关窗间隙。
  const surfaces = [
    createSnowpack(parent, random, 'CounterSnow', .93, -3.399, -2.51, -1.951, -.78, .006, .021),
    createSnowpack(parent, random, 'FrameSnow', .7165, -2.775, -1.55, -3.004, -2.886, .0035, .0033),
    createSnowpack(parent, random, 'SillSnow', .2505, -2.795, -1.4, -2.975, -2.833, .005, .015),
    createSnowpack(parent, random, 'RugSnow', .024, -1.155, -.28, -1.767, .12, .012, .018),
    createSnowpack(parent, random, 'WindowSnowpack', 0, -3.41, -.28, -2.84, .12, .011, .038),
  ]
  const flakes = Array.from({ length: CAPACITY }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, phase: 0,
  }))
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage)
  const radius = new BufferAttribute(new Float32Array(CAPACITY), 1).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('radius', radius)
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { pixels: { value: 900 } },
    vertexShader: `
      attribute float radius;
      uniform float pixels;
      varying float shade;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(pixels * (.006 + .009 * radius) / max(-eye.z, .18), 1., 14.);
        shade = (.6 + radius * .35) * smoothstep(.015, .09, position.y);
      }
    `,
    fragmentShader: `
      varying float shade;
      void main() {
        vec2 uv = gl_PointCoord - .5;
        float r = length(uv) * (1. + .13 * cos(6. * atan(uv.y, uv.x)));
        gl_FragColor = vec4(.72, .84, 1., shade * (1. - smoothstep(.10, .50, r)));
        #include <colorspace_fragment>
      }
    `,
  })
  const air = new Points(geometry, material)
  air.name = 'WindowFlakes'
  air.frustumCulled = false
  air.visible = false
  air.renderOrder = 4
  parent.add(air)
  let count = 0
  let pending = 0
  let seconds = 0

  /** 雪花越过窗框后逐渐失去水平速度。落下时就近堆在碰到的表面。 */
  const update = (dt: number, opening: number, draft: number, roomC: number, pixels: number, reduce: boolean) => {
    if (dt <= 0) return
    seconds += dt
    material.uniforms.pixels.value = pixels
    const gust = .79 + .23 * Math.sin(seconds * 1.86) + .14 * Math.sin(seconds * 3.71)
    const crosswind = .34 * Math.sin(seconds * .88) + .19 * Math.sin(seconds * 2.45)
    pending = opening > .12 ? pending + dt * (52 + 33 * draft) * opening * gust : 0
    while (pending >= 1 && count < CAPACITY) {
      const f = flakes[count++]
      // 下沿回流慢。高处的侧风能把同一簇雪送到靠窗的手冲台。
      const lane = random()
      const eddy = lane < .17
      const high = !eddy && lane < .34 - crosswind * .12
      const spread = (random() + random() - 1)
      f.x = sash.position.x + (high ? .54 : .72) + spread * .39 + .075 * Math.sin(seconds * 1.19)
      f.y = sash.position.y + (eddy ? .05 + .34 * random() : high ? .91 + .27 * random() : .15 + 1.02 * random())
      f.z = sash.position.z - .04 + .042 * random()
      f.size = random()
      f.phase = random() * Math.PI * 2
      f.vx = (high ? -.67 : .08) + crosswind + (random() - .5) * .58
      f.vy = .47 + f.size * .22 + random() * .22
      const push = eddy ? .12 + random() * .34 : high ? 1.32 + random() * .67 : .39 + 1.73 * random() ** 1.7
      f.vz = push * (.78 + .34 * draft) * (.55 + .58 * gust)
      pending--
    }
    const friction = Math.exp(-dt * (opening > 0 ? .91 : 2.8))
    for (let i = count - 1; i >= 0; i--) {
      const f = flakes[i]
      const { x, y, z } = f
      f.vz *= friction
      f.vx *= friction
      f.phase += dt * 4.7
      f.x += dt * (f.vx + .18 * Math.sin(f.phase) + .09 * Math.cos(seconds * 1.3 + z * 6))
      f.z += dt * (f.vz + .081 * Math.cos(f.phase))
      f.y -= dt * f.vy
      // 求出本帧穿过各平面的位置，防止帧率低时越过窄窗框。
      let landed = false
      for (const surface of surfaces) {
        if (y <= surface.y || f.y > surface.y) continue
        const t = (y - surface.y) / (y - f.y)
        if (surface.land(x + (f.x - x) * t, z + (f.z - z) * t, f.size)) {
          landed = true
          break
        }
      }
      if (landed || f.y <= 0) {
        // 末尾的粒子已算过本帧的位置，把它移到刚空出的槽位。
        flakes[i] = flakes[--count]
        flakes[count] = f
      }
    }
    for (let i = 0; i < count; i++) {
      const f = flakes[i]
      position.setXYZ(i, f.x, f.y, f.z)
      radius.setX(i, f.size)
    }
    geometry.setDrawRange(0, count)
    air.visible = !reduce && count > 0
    radius.needsUpdate = position.needsUpdate = count > 0
    for (const surface of surfaces) surface.update(dt, roomC)
  }

  /** 加载场景时各画一个点或三角形，让显卡提前准备飞雪和雪面。 */
  function warmup(render: () => void) {
    const objects = [air, ...surfaces.map(surface => surface.cover)]
    const saved = objects.map(({ visible, frustumCulled, geometry }) =>
      ({ visible, frustumCulled, ...geometry.drawRange }))
    try {
      for (const object of objects) {
        object.visible = true
        object.frustumCulled = false
        object.geometry.setDrawRange(0, object === air ? 1 : 3)
      }
      render()
    } finally {
      objects.forEach((object, i) => {
        const { visible, frustumCulled, start, count } = saved[i]
        object.visible = visible
        object.frustumCulled = frustumCulled
        object.geometry.setDrawRange(start, count)
      })
    }
  }
  return Object.assign(update, { warmup })
}
