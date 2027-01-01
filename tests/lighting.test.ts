import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { BufferGeometry, Group, Mesh, PerspectiveCamera, Quaternion, Raycaster, Scene, Vector3, type WebGLRenderer } from 'three'
import { createWindowReflection } from '../src/view/window.ts'
import plan from '../src/view/cabin.json' with { type: 'json' }
import { fireFrame } from '../src/view/fire-frame.ts'

/** 解析已发布的 GLB，校验文件头并保留顶点数据的起始位置。 */
function readCabin() {
  const file = readFileSync(new URL('../public/cabin/cabin.glb', import.meta.url))
  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.length)
  assert.equal(file.toString('ascii', 16, 20), 'JSON')
  const end = 20 + file.readUInt32LE(12)
  return { model: JSON.parse(file.toString('utf8', 20, end)), binary: file.subarray(end + 8) }
}

const { model, binary } = readCabin()

/** 找到唯一的场景节点，避免同名物件抢占操作目标。 */
function node(name: string) {
  const matches = model.nodes.filter((entry: { name: string }) => entry.name === name)
  assert.equal(matches.length, 1, name)
  return matches[0]
}

/** 从 glTF 网格读取本地坐标。Blender 导出的位置分量是小端浮点数。 */
function positions(name: string) {
  const primitive = model.meshes[node(name).mesh].primitives[0]
  const accessor = model.accessors[primitive.attributes.POSITION]
  const view = model.bufferViews[accessor.bufferView]
  assert.equal(accessor.componentType, 5126)
  return Array.from({ length: accessor.count }, (_, i) => {
    const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0) + i * (view.byteStride ?? 12)
    return [0, 4, 8].map((component) => binary.readFloatLE(offset + component))
  })
}

test('炉火熄灭时，火光、火焰和余烬都归零', () => {
  for (const seconds of [0, 0.21, 2, 19]) {
    assert.deepEqual(fireFrame(0, seconds), { light: 0, flame: 0, ember: 0 })
  }
})

test('炉火燃烧时，光照亮度随时间变化', () => {
  const first = fireFrame(1, 0)
  const next = fireFrame(1, 0.21)
  assert.ok(first.light > 0 && next.light > 0)
  assert.notEqual(first.light, next.light)
})

test('场景中的交互点和碰撞体与清单的坐标一致', () => {
  for (const [name, expected] of Object.entries(plan.anchors)) {
    const actual = node(name).translation
    expected.forEach((v, i) => assert.ok(Math.abs(v - actual[i]) < 0.00001, name))
  }
  for (const { name, min, max } of plan.colliders) {
    const collider = node('Collider_' + name)
    assert.deepEqual(collider.extras, { min, max })
    min.forEach((v, i) => assert.ok(v < max[i], name))
  }
})

test('入口和两处站立镜头与家具之间至少相隔 23 厘米', () => {
  const { entry, hearth, counter } = plan.cameras
  for (const view of [entry, hearth, counter]) {
    const [x, , z] = view.position
    for (const { name, min, max } of plan.colliders) {
      const dx = Math.max(min[0] - x, 0, x - max[0])
      const dz = Math.max(min[2] - z, 0, z - max[2])
      assert.ok(Math.hypot(dx, dz) >= 0.23, name)
    }
  }
})

test('拾柴点只落在劈好的柴堆内', () => {
  const point = plan.anchors.Logs
  const hits = plan.colliders.filter(({ min, max }) =>
    point.every((value, i) => value >= min[i] && value <= max[i]))
  assert.deepEqual(hits.map(({ name }) => name), ['SplitPile'])
})

test('板岩炉台靠近通道的前角在碰撞范围内', () => {
  const stove = node('Stove')
  const origin = new Vector3().fromArray(stove.translation)
  const rotation = new Quaternion().fromArray(stove.rotation)
  const corner = positions('Stove_Slate')
    .map((point) => new Vector3().fromArray(point).applyQuaternion(rotation).add(origin))
    .reduce((front, next) => next.z > front.z ? next : front)
  assert.ok(plan.colliders.some(({ min, max }) =>
    corner.toArray().every((value, i) => value >= min[i] && value <= max[i])))
})

test('左窗两枚铰链都穿过窗扇的旋转轴', () => {
  const [pivotX, , pivotZ] = node('WindowSash').translation
  const hinges = positions('Cabin_Brass')
  for (const height of [0.965, 1.739]) {
    assert.ok(hinges.some(([x, y, z]) =>
      Math.abs(y - height) < 0.07 && Math.hypot(x - pivotX, z - pivotZ) < 0.001))
  }
})

test('开窗时，木框和铜把手一起绕左铰链转向室外', () => {
  const sash = node('WindowSash')
  const children = sash.children.map((index: number) => model.nodes[index].name)
  assert.ok(children.includes('WindowSash_Pine'))
  assert.ok(children.includes('WindowSash_Brass'))
  const allX = positions('WindowSash_Pine').map(([x]) => x)
  assert.ok(Math.abs(Math.min(...allX)) < 0.01)
  assert.ok(Math.max(...allX) > 1.19)
  const angle = 65 * Math.PI / 180
  for (const [x, , z] of positions('WindowSash_Brass')) {
    assert.ok(sash.translation[2] + z * Math.cos(angle) - x * Math.sin(angle) < -3.7)
  }
})

test('炉膛的三块柴可以单独显隐', () => {
  for (const name of ['FireLog1', 'FireLog2', 'FireLog3']) {
    const children = node(name).children.map((i: number) => model.nodes[i].name)
    assert.ok(children.includes(name + '_Bark'))
    assert.ok(children.includes(name + '_EndGrain'))
    assert.ok(children.includes(name + '_Pine'))
  }
})

test('拾取和旋转操作可以分别控制各件器具', () => {
  for (const name of ['Axe', 'ChopLog', 'SplitLogs', 'StoveDoor', 'FireTinder', 'Mercury',
    'Kettle', 'KettleLid', 'HandMill', 'GrinderHandle', 'Brewer', 'PaperStack',
    'FilterPaper', 'CoffeeGrounds', 'WetGrounds', 'Cup', 'CoffeeInCup']) {
    assert.ok(node(name).children.length > 0, name)
  }
  const parts = node('Kettle').children.map((i: number) => model.nodes[i].name)
  assert.ok(parts.includes('Spout') && parts.includes('KettleLid'))
})

test('杯内只有一张双面滤纸，纸口的 20 道褶低于杯沿约 1 毫米', () => {
  const paper = node('FilterPaper')
  assert.equal(paper.children.length, 1)
  const mesh = model.meshes[model.nodes[paper.children[0]].mesh]
  const material = model.materials[mesh.primitives[0].material]
  assert.equal(material.doubleSided, true)
  assert.equal(material.alphaMode, 'BLEND')
  const points = positions('FilterPaper_Paper')
  const rim = Math.max(...points.map(([, y]) => y))
  const ceramic = Math.max(...positions('Brewer_Enamel').map(([, y]) => y))
  assert.ok(Math.abs(ceramic - paper.translation[1] - rim - 0.001) < 0.00001)
  const ring = points.filter(([, y]) => Math.abs(y - rim) < 0.00001)
    .sort(([x, , z], [u, , v]) => Math.atan2(z, x) - Math.atan2(v, u))
    .map(([x, , z]) => Math.hypot(x, z))
  const peaks = ring.filter((r, i) => r > ring.at(i - 1)! && r > ring[(i + 1) % ring.length])
  assert.equal(peaks.length, 20)
})

test('发布的木纹材质包含颜色、粗糙度和法线贴图', () => {
  const pine = model.materials.find(({ name }: { name: string }) => name === 'Pine')
  assert.ok(pine)
  for (const texture of [pine.pbrMetallicRoughness.baseColorTexture,
    pine.pbrMetallicRoughness.metallicRoughnessTexture, pine.normalTexture]) {
    assert.equal(typeof model.images[model.textures[texture.index].source].bufferView, 'number')
  }
})

test('远处松林通过实例共用树冠网格', () => {
  const instances = node('FarSpruce').extensions.EXT_mesh_gpu_instancing
  assert.ok(model.accessors[instances.attributes.TRANSLATION].count > 1)
})

test('从座位或窗边仰望三角窗时，天幕覆盖到屋梁', () => {
  const primitive = model.meshes[node('Horizon_Sky').mesh].primitives[0]
  const geometry = new BufferGeometry().setFromPoints(
    positions('Horizon_Sky').map((p) => new Vector3().fromArray(p)))
  const indices = model.accessors[primitive.indices]
  const view = model.bufferViews[indices.bufferView]
  const start = (view.byteOffset ?? 0) + (indices.byteOffset ?? 0)
  const width = indices.componentType === 5123 ? 2 : 4
  geometry.setIndex(Array.from({ length: indices.count }, (_, i) =>
    binary.readUIntLE(start + i * width, width)))
  const sky = new Mesh(geometry)
  const seat = plan.cameras.seat
  // 在两处分别望向屋梁下缘，射线范围取浏览器相机的近、远裁剪面。
  for (const [eye, pitch] of [[seat.position, 40], [[0, 1.53, -2.55], 78]] as const) {
    const direction = new Vector3(0, Math.tan(pitch * Math.PI / 180), -1).normalize()
    const ray = new Raycaster(new Vector3().fromArray(eye), direction, 0.028, 240)
    assert.ok(ray.intersectObject(sky).length, `仰角 ${pitch}° 时天幕有缺口`)
  }
})

test('四张 Cycles 参考图都不记录 Blender 工程路径', () => {
  for (const name of Object.keys(plan.cameras)) {
    const image = readFileSync(new URL(`../art/cycles/${name}.jpg`, import.meta.url))
    assert.ok(!image.includes('Blender:File:'), name)
  }
})

test('墙板、地板、木家具和树墩切面使用各自的粗糙度贴图', () => {
  const images = ['Cladding', 'Floorboards', 'Pine', 'EndGrain', 'Worktop', 'Footpath'].map(name => {
    const material = model.materials.find((entry: { name: string }) => entry.name === name)
    const index = material.pbrMetallicRoughness.metallicRoughnessTexture.index
    return model.textures[index].source
  })
  assert.equal(new Set(images).size, images.length)
})

test('黄铜使用颜色、金属度与粗糙度、法线三张独立贴图', () => {
  const brass = model.materials.find((entry: { name: string }) => entry.name === 'Brass')
  const pbr = brass.pbrMetallicRoughness
  const sources = [pbr.baseColorTexture, pbr.metallicRoughnessTexture, brass.normalTexture]
    .map(texture => model.textures[texture.index].source)
  assert.equal(new Set(sources).size, 3)
  assert.ok((pbr.metallicFactor ?? 1) > 0.8)
})

test('树墩边几放杯处平稳，外围木面有实际起伏', () => {
  const top = positions('SideStump_EndGrain').filter(([, y]) => y > 0.5)
  const heights = top.filter(([x, , z]) => Math.hypot(x, z) > 0.10).map(([, y]) => y)
  assert.ok(Math.max(...heights) - Math.min(...heights) > 0.005)
  // 杯足之外多留一厘米放置余量。
  const foot = positions('Cup_Clay').filter(([, y]) => y < 0.001)
  const radius = Math.max(...foot.map(([x, , z]) => Math.hypot(x, z)))
  const support = top.filter(([x, , z]) => Math.hypot(x, z) < radius + 0.01)
  assert.ok(support.length > 1)
  for (const [, y] of support) assert.ok(Math.abs(y - plan.anchors.SideTable[1]) < 0.0001)
})

test('咖啡豆留在罐底和玻璃内壁以内', () => {
  for (const [x, y, z] of positions('BeanJar_Roast')) {
    const radius = Math.hypot(x, z)
    // 玻璃罐的内底在外缘分两段向上弯曲。
    const floor = Math.max(0.009, 0.009 + 0.4 * (radius - 0.057), 0.011 + 4 / 3 * (radius - 0.062))
    assert.ok(radius < 0.065 && y >= floor)
  }
})

test('火柴盒的纸板和印刷面都有纤维纹理和哑光表面', () => {
  for (const name of ['Matchbox_Card', 'Matchbox_MatchPrint']) {
    const primitive = model.meshes[node(name).mesh].primitives[0]
    const { pbrMetallicRoughness: surface, normalTexture } = model.materials[primitive.material]
    assert.equal(surface.metallicFactor, 0)
    assert.ok(surface.roughnessFactor >= 0.9)
    assert.ok(surface.baseColorTexture && normalTexture)
    assert.ok(primitive.attributes.TEXCOORD_0 !== undefined)
  }
})

/** 从入口灯沿直线检查手冲台。桌腿的外表面和台面下方各取一个点。 */
function counterShadow(target: Vector3) {
  const source = new Vector3().fromArray(plan.lights.entry.position)
  const ray = new Raycaster(source, target.clone().sub(source).normalize(), 0.05, target.distanceTo(source))
  const furniture = ['CoffeeCounter', 'Entrance'].flatMap(group =>
    node(group).children.map((i: number) => model.nodes[i])
      .filter(({ name }: { name: string }) => !name.endsWith('_Contact'))
      .map(({ name, mesh }: { name: string, mesh: number }) => {
        const geometry = new BufferGeometry().setFromPoints(
          positions(name).map(point => new Vector3().fromArray(point)))
        const indices = model.accessors[model.meshes[mesh].primitives[0].indices]
        const view = model.bufferViews[indices.bufferView]
        const start = (view.byteOffset ?? 0) + (indices.byteOffset ?? 0)
        const width = indices.componentType === 5123 ? 2 : 4
        geometry.setIndex(Array.from({ length: indices.count }, (_, i) =>
          binary.readUIntLE(start + i * width, width)))
        const object = new Mesh(geometry)
        object.name = name
        return object
      }))
  return ray.intersectObjects(furniture, false)[0]?.object.name
}

test('从入口灯可以直射靠门桌腿和短横撑的外侧', () => {
  assert.equal(counterShadow(new Vector3(-2.56, 0.31, 1.26)), undefined)
  assert.equal(counterShadow(new Vector3(-2.87, 0.28, 1.31)), undefined)
})

test('手冲台挡住入口灯射向台面深处下方的光线', () => {
  assert.match(counterShadow(new Vector3(-3.28, 0.38, -0.48)) ?? '', /^CoffeeCounter_/)
})

test('铸铁、钢盆、陶釉和地毯各有独立的凹凸与粗糙度贴图', () => {
  const normals = new Set<number>()
  const finishes = new Set<number>()
  for (const name of ['Iron', 'Steel', 'Stoneware', 'Rug']) {
    const material = model.materials.find((entry: { name: string }) => entry.name === name)
    normals.add(model.textures[material.normalTexture.index].source)
    finishes.add(model.textures[material.pbrMetallicRoughness.metallicRoughnessTexture.index].source)
  }
  assert.equal(normals.size, 4)
  assert.equal(finishes.size, 4)
})

test('龙头水流从起泡器中心下方流出', () => {
  const [x, y, z] = node('Faucet').translation
  const rim = positions('CoffeeCounter_Brass').filter(([u, h, v]) =>
    Math.abs(h - y - .001) < .0001 && Math.hypot(u - x, v - z) < .02)
  assert.ok(rim.length >= 32)
  for (const [u, , v] of rim) assert.ok(Math.abs(Math.hypot(u - x, v - z) - .014) < .0011)
})

test('反弹光覆盖整间木屋，探针分层处复制边缘数据', () => {
  const data = readFileSync(new URL('../public/cabin/indirect.bin', import.meta.url))
  const [x, y, z] = plan.indirect.cells
  const slice = x * y * 8
  assert.equal(data.length, slice * (z + 2) * 7)
  const layer = (i: number) => data.subarray(i * slice, (i + 1) * slice)
  for (let i = 0; i < 7; i++) {
    const first = i * (z + 2)
    assert.deepEqual(layer(first), layer(first + 1))
    assert.deepEqual(layer(first + z), layer(first + z + 1))
  }
  assert.ok(!layer(1).equals(layer(z)))
})

test('玩家走动时镜像相机与玩家到主窗的距离相同', () => {
  const model = new Group()
  const fixed = new Mesh(new BufferGeometry().setFromPoints(
    positions('Cabin_WindowGlass').map(point => new Vector3().fromArray(point))))
  fixed.name = 'Cabin_WindowGlass'
  const pane = new Mesh()
  pane.name = 'WindowSash_WindowGlass'
  model.add(fixed, pane)
  const camera = new PerspectiveCamera(54, 1.6, .028, 240)
  const positionsSeen: number[][] = []
  const renderer = {
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    render(_scene: Scene, mirror: PerspectiveCamera) {
      mirror.updateMatrixWorld()
      positionsSeen.push(new Vector3().setFromMatrixPosition(mirror.matrixWorld).toArray())
    },
  } as unknown as WebGLRenderer
  const reflect = createWindowReflection(new Scene(), model, renderer)
  camera.position.set(1, 1.5, 2)
  reflect(camera, false)
  camera.position.set(-.5, 1, -2)
  reflect(camera, false)
  assert.deepEqual(positionsSeen, [[1, 1.5, -8], [-.5, 1, -4]])
})

test('旺火在数秒内有明显起落，炭缝的亮度变化更缓', () => {
  const samples = Array.from({ length: 600 }, (_, i) => fireFrame(1, i / 60))
  const light = samples.map(frame => frame.light)
  const ember = samples.map(frame => frame.ember)
  const means = Array.from({ length: 10 }, (_, i) =>
    light.slice(i * 60, (i + 1) * 60).reduce((a, b) => a + b) / 60)
  assert.ok(Math.max(...means) - Math.min(...means) > .38)
  assert.ok(Math.min(...light) > 0)
  assert.ok(Math.max(...ember) - Math.min(...ember) < .28)
})

test('炉膛内壁从炉排下方到挡烟板之间没有横缝', () => {
  const wall = positions('Stove_Fireback')
  const levels = new Set(wall.map(([, y]) => y))
  assert.equal(levels.size, 2)
  assert.ok(Math.min(...levels) < .54 && Math.max(...levels) > 1.18)
  const back = wall.filter(([, , z]) => z < -.273)
  assert.ok(back.some(([x]) => x < -.32) && back.some(([x]) => x > .32))
})

test('炉门玻璃的烟渍跟着门轴转动，内壁和炭床留在炉内', () => {
  const glass = node('StoveDoor_StoveGlass')
  assert.ok(node('StoveDoor').children.includes(model.nodes.indexOf(glass)))
  const material = model.materials[model.meshes[glass.mesh].primitives[0].material]
  assert.equal(material.alphaMode, 'BLEND')
  assert.ok(material.pbrMetallicRoughness.baseColorTexture)
  for (const name of ['Stove_Fireback', 'Stove_Ember']) {
    assert.ok(node('Stove').children.includes(model.nodes.indexOf(node(name))))
  }
  const bed = model.meshes[node('Stove_Ember').mesh].primitives[0]
  assert.ok(model.materials[bed.material].emissiveTexture)
  assert.ok(model.materials[bed.material].normalTexture)
})

test('手冲台固定阴影避开可拿走的咖啡杯', () => {
  const [x, y, z] = plan.anchors.CupRest
  const patch = positions('CoffeeCounter_Contact')
  assert.ok(patch.some(([, height]) => height > y))
  assert.ok(patch.every(([u, h, v]) => h < y || Math.hypot(x - u, z - v) > .13))
})

test('入口和劈柴区的烛芯位于各自光源下方', () => {
  for (const name of ['entry', 'wall'] as const) {
    const lamp = name === 'entry' ? 'EntryLantern' : 'WallLantern'
    const fixture = node(lamp)
    plan.lights[name].position.forEach((v, i) => assert.ok(Math.abs(v - fixture.translation[i]) < .0001))
    assert.ok(positions(lamp + '_Wax').length > 1000)
    assert.ok(positions(lamp + '_Wick').every(([, y]) => y < 0 && y > -.05))
    assert.equal(model.nodes.some((item: { name: string }) => item.name === lamp + '_Bulb'), false)
  }
  assert.ok(node('DeskLamp_Bulb'))
})
