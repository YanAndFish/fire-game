import {
  Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, PointLight, SpotLight, Vector3,
} from 'three'

/** 按器具底部离台面的距离控制接触阴影，返回绘制前的更新函数。 */
export function createCounterShadows(model: Group, desk: PointLight, beam: SpotLight) {
  const template = model.getObjectByName('CoffeeCounter_Contact') as Mesh<PlaneGeometry, MeshBasicMaterial>
  const plane = new PlaneGeometry(2, 2)
  const counter = model.getObjectByName('CupRest')!.position
  const sideTable = model.getObjectByName('SideTable')!.position
  const stove = model.getObjectByName('StoveTop')!.position
  const mat = model.getObjectByName('KettleRest')!.position.clone()
  mat.y = counter.y + .014

  /** 记录上次投影时的姿态，让静止的器具共用缓存的台灯阴影。 */
  function track(name: string, radius: number, supports: Vector3[]) {
    const prop = model.getObjectByName(name)!
    const patch = new Mesh(plane, template.material.clone())
    patch.visible = false
    patch.name = name + '_Contact'
    patch.layers.enable(1)
    patch.rotation.x = -Math.PI / 2
    model.add(patch)
    const opaque: Mesh[] = []
    prop.traverse(node => {
      if (node instanceof Mesh && !node.material.transparent) opaque.push(node)
    })
    const last = prop.position.clone()
    const rotation = prop.quaternion.clone()
    let casting = false
    return () => {
      const p = prop.position
      const base = supports.find(s => Math.abs(p.y - s.y) < .078 && Math.hypot(p.x - s.x, p.z - s.z) < .12)
      patch.visible = prop.visible && !!base
      if (base && prop.visible) {
        const lift = Math.abs(p.y - base.y)
        const offset = Math.hypot(p.x - base.x, p.z - base.z)
        patch.position.set(p.x, base.y + .0008, p.z)
        patch.scale.setScalar(radius + .45 * lift)
        patch.material.opacity = .86 * (1 - MathUtils.smoothstep(lift, .002, .078))
          * (1 - MathUtils.smoothstep(offset, .04, .12))
      }
      const near = prop.visible && p.distanceToSquared(desk.position) < 1.9 ** 2
      const moved = last.distanceToSquared(p) > .001 ** 2 || rotation.angleTo(prop.quaternion) > .01
      if (near === casting && !(near && moved)) return false
      if (near !== casting) {
        casting = near
        for (const mesh of opaque) mesh.castShadow = near
      }
      last.copy(p)
      rotation.copy(prop.quaternion)
      return true
    }
  }

  // 滤杯只能落在手冲台上。阴影直接跟着底座移动。
  const brewer = model.getObjectByName('Brewer')!.position
  const brewerBase = new Vector3(0, counter.y, 0)
  const updates = [
    track('Cup', .098, [counter, sideTable]),
    track('Brewer', .107, [brewerBase]),
    track('Kettle', .126, [mat, stove]),
    track('BeanJar', .101, [model.getObjectByName('BeanJar')!.position.clone()]),
  ]
  return () => {
    brewerBase.set(brewer.x, counter.y, brewer.z)
    for (const update of updates) {
      if (update()) desk.shadow.needsUpdate = beam.shadow.needsUpdate = true
    }
  }
}
