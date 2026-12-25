import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fireFrame } from '../src/view/fire-frame.ts'

/** 读取 GLB 头部和 JSON 块，核对发布的模型及材质。 */
function readLightingModel() {
  const file = readFileSync(new URL('../public/cabin/lighting.glb', import.meta.url))
  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  assert.equal(file.readUInt32LE(4), 2)
  assert.equal(file.readUInt32LE(8), file.length)
  assert.equal(file.toString('ascii', 16, 20), 'JSON')
  return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
}

test('炉火强度为 0 时，火光、火焰和余烬的亮度为 0', () => {
  for (const seconds of [0, 0.21, 2, 19]) {
    assert.deepEqual(fireFrame(0, seconds), { light: 0, flame: 0, ember: 0 })
  }
})

test('炉火燃烧时，拉开时间取样能看到亮度变化', () => {
  const first = fireFrame(1, 0)
  const next = fireFrame(1, 0.21)
  assert.ok(first.light > 0 && next.light > 0)
  assert.notEqual(first.light, next.light)
})

test('模型的窗扇包含可随铰链转动的木框', () => {
  const { nodes } = readLightingModel()
  const sash = nodes.find(({ name }: { name: string }) => name === 'WindowSash')
  assert.ok(sash)
  assert.ok(Math.abs(sash.translation[2] + 2.88) < 0.00001)
  assert.ok(sash.children.some((child: number) => nodes[child].name.startsWith('SashRail')))
})

test('发布的木纹材质包含颜色、粗糙度和法线贴图', () => {
  const { materials, textures, images } = readLightingModel()
  const pine = materials.find(({ name }: { name: string }) => name === 'Pine')
  assert.ok(pine)
  for (const texture of [pine.pbrMetallicRoughness.baseColorTexture,
    pine.pbrMetallicRoughness.metallicRoughnessTexture, pine.normalTexture]) {
    assert.equal(typeof images[textures[texture.index].source].bufferView, 'number')
  }
})

test('发布的 Cycles 参考图不记录 Blender 工程路径', () => {
  for (const name of ['fire-on.jpg', 'fire-off.jpg']) {
    const image = readFileSync(new URL(`../docs/lighting/${name}`, import.meta.url))
    assert.ok(!image.includes('Blender:File:'), name)
  }
})
