import { Group, MathUtils, Mesh, MeshStandardMaterial, Texture, Uniform } from 'three'
import { createFuelStack } from './fuel.ts'
import { flameSheets } from './flames.ts'

/** 按木段上的位置计算温度。靠近炭床的一侧先焦黑，热光从树皮裂口透出。 */
function charWood(surface: MeshStandardMaterial, bed: MeshStandardMaterial, noise: Texture, heat: Uniform<number>, burn: Uniform<number>) {
  const material = surface.clone()
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      heat, burn, grain: { value: noise }, cracks: { value: bed.emissiveMap }, crust: { value: bed.map },
    })
    shader.vertexShader = 'varying vec3 wood;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwood = position;')
    shader.fragmentShader = `
      varying vec3 wood;
      uniform float heat, burn;
      uniform sampler2D cracks, crust, grain;
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 coords = vec2(wood.x * 1.62 + wood.z * .91, wood.y * 5.6 - wood.z * 3.31);
        vec3 patchiness = texture2D(grain, coords * vec2(1.36, .73)).rgb - .5;
        coords += .043 * patchiness.rg;
        vec3 fissure = texture2D(cracks, coords).rgb;
        float dust = texture2D(crust, coords).r;
        float fleck = texture2D(crust, coords * 3.2).r;
        float scale = clamp(.47 + 2.7 * dust + 1.8 * fleck + .93 * patchiness.r, .12, 1.42);
        float groove = 1. - smoothstep(.065, .48, vColor.r);
        float contact = clamp(.46 - 5.9 * wood.y + .12 * sin(wood.x * 27.) + .83 * patchiness.g, 0., 1.);
        float age = burn + (.13 * (contact - .5) + .079 * patchiness.b) * smoothstep(0., .1, burn);
        float charred = smoothstep(.001, .129, age + .029 * groove * smoothstep(0., .025, burn));
        float grey = smoothstep(.49, .89, age + .49 * patchiness.r + .58 * dust - .24 * groove);
        float relief = .12 + .88 * vColor.r;
        vec3 coal = vec3(.0027, .0023, .0021) * scale + dust * .05;
        vec3 ash = vec3(.153, .157, .162) * scale;
        diffuseColor.rgb = mix(diffuseColor.rgb * .29, mix(coal, ash, grey) * relief, charred);
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float red = smoothstep(.125, .32, age) * (1. - smoothstep(.595, .98, age - .14 * groove));
        float hot = heat * red * smoothstep(.18, .97, contact + .58 * patchiness.r);
        float opening = groove * smoothstep(.22, .8, contact + patchiness.b + fleck);
        totalEmissiveRadiance += hot * (vec3(.13, .0022, .0002) + vec3(4.7, .145, .001) * opening
          + fissure * vec3(1.9, .39, .097));
      `)
      .replace('#include <opaque_fragment>', `
        // 只降低灰层漫反射的饱和度，保留缝底的红光。
        float value = dot(totalDiffuse, vec3(.38, .49, .13));
        outgoingLight += (vec3(value) - totalDiffuse) * grey * .83;
        // 炭皮粗糙，朝向炉门的一面只留下微弱高光。
        outgoingLight -= (reflectedLight.directSpecular + reflectedLight.indirectSpecular)
          * (.44 + .48 * charred);
        #include <opaque_fragment>
      `)
  }
  return material
}

/** 让炭床和每根柴独立受热。添柴时，新放入的柴从干木开始变黑。 */
export function createCombustion(model: Group, flow: Texture, time: Uniform<number>) {
  const power = new Uniform(0)
  const heat = new Uniform(0)
  const wind = new Uniform(0)
  const sheets = flameSheets(flow, time, power, wind)
  model.getObjectByName('Stove')!.add(sheets)
  const bed = (model.getObjectByName('Stove_Ember') as Mesh).material as MeshStandardMaterial
  bed.color.multiplyScalar(.074)
  bed.emissive.setRGB(1, .37, .16)
  bed.emissiveIntensity = 0
  bed.onBeforeCompile = shader => {
    shader.uniforms.fireTime = time
    shader.fragmentShader = 'uniform float fireTime;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float pulse = sin(23. * vMapUv.x + 17. * vMapUv.y + fireTime * 1.87);
        totalEmissiveRadiance += emissive * vec3(.072, .0023, .0001);
        totalEmissiveRadiance *= (.61 + .39 * pulse) * (.24 + .76 * vColor.r);
      `)
  }
  const logs = [1, 2, 3].map(index => {
    const log = model.getObjectByName('FireLog' + index)!
    const burn = new Uniform(0)
    log.traverse(node => {
      if (node instanceof Mesh) node.material = charWood(node.material, bed, flow, heat, burn)
    })
    return { log, burn }
  })
  return {
    sheets,
    setFuel: createFuelStack(logs),
    /** 在火势改变后调节火焰和炭缝。熄火时让余烬逐渐冷却。 */
    update(flame: number, ember: number, draft: number, dt: number) {
      sheets.visible = flame > .005
      power.value = flame
      wind.value = draft
      heat.value = MathUtils.damp(heat.value, ember, ember > heat.value ? 2.7 : 1.3, dt)
      if (heat.value < .001) heat.value = 0
      bed.emissiveIntensity = heat.value * 8.6
    },
  }
}
