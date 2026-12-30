import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, PointLight, SpotLight } from 'three'
import plan from '../src/view/cabin.json' with { type: 'json' }
import { createCounterShadows } from '../src/view/counter-shadows.ts'

/** 按游戏坐标摆放器具，记录台灯在哪些帧需要更新投影。 */
function counter() {
  const model = new Group()
  const desk = new PointLight()
  desk.position.fromArray(plan.lights.desk.position)
  const beam = new SpotLight()
  const { CupRest, SideTable, StoveTop, KettleRest, Beans } = plan.anchors
  const places = {
    CupRest, SideTable, StoveTop, KettleRest, Cup: CupRest, Kettle: KettleRest,
    BeanJar: [Beans[0], CupRest[1], Beans[2]], Brewer: [-2.74, 1.052, -.64],
    CoffeeCounter_Contact: [0, 0, 0],
  }
  for (const [name, point] of Object.entries(places)) {
    const prop = new Mesh()
    prop.name = name
    prop.position.fromArray(point)
    model.add(prop)
  }
  const get = (name: string) => model.getObjectByName(name) as Mesh
  const update = createCounterShadows(model, desk, beam)
  update()
  desk.shadow.needsUpdate = beam.shadow.needsUpdate = false
  return { get, update, desk, beam }
}

test('端走咖啡后杯底阴影消失，落在台上的滤杯有自己的阴影', () => {
  const { get, update, desk, beam } = counter()
  assert.equal(get('Cup_Contact').visible, true)
  assert.equal(get('Brewer_Contact').visible, false)
  get('Cup').position.set(-1.7, 1.15, -.46)
  get('Brewer').position.set(-2.935, .93, -.785)
  update()
  assert.equal(get('Cup_Contact').visible, false)
  assert.equal(get('Brewer_Contact').visible, true)
  assert.equal(get('Brewer_Contact').position.x, get('Brewer').position.x)
  assert.equal(desk.shadow.needsUpdate, true)
  assert.equal(beam.shadow.needsUpdate, true)
})

test('把杯子放到树墩上时，接触阴影落在边几上', () => {
  const { get, update } = counter()
  const cup = get('Cup')
  cup.position.fromArray(plan.anchors.SideTable)
  update()
  const patch = get('Cup_Contact')
  assert.ok(patch.visible && patch.position.distanceTo(cup.position) < .001)
  assert.equal(cup.castShadow, false)
  cup.visible = false
  update()
  assert.equal(patch.visible, false)
})

test('器具停稳后，台灯复用阴影', () => {
  const { update, desk, beam } = counter()
  update()
  assert.equal(desk.shadow.needsUpdate, false)
  assert.equal(beam.shadow.needsUpdate, false)
})
