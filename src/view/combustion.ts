import {
  DoubleSide, Group, MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, ShaderMaterial, Texture, Uniform,
} from 'three'
import { createFuelStack } from './fuel.ts'

/** 根据上升气流扭动火舌。火焰从炭缝间升起，靠近顶部时分离成细小的亮边。 */
function flameSheets(flow: Texture, time: Uniform<number>, power: Uniform<number>, wind: Uniform<number>) {
  const group = new Group()
  group.visible = false
  flow.wrapS = flow.wrapT = RepeatWrapping
  const plane = new PlaneGeometry(.712, 1, 20, 1)
  // 将各层弯成浅弧，从侧面看时火苗也会绕到柴的两侧。
  for (const [i, depth] of [-.15, -.032, .045, .193].entries()) {
    const material = new ShaderMaterial({
      name: 'Flame',
      uniforms: { flow: { value: flow }, time, power, wind, layer: { value: i } },
      transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      vertexShader: `
        uniform float layer, power;
        varying vec2 coord;
        void main() {
          coord = uv;
          vec3 p = position;
          p.z += .042 * sin(14. * p.x + 2.5 * layer);
          float height = layer < 1.5 ? .612 : (layer < 2.5 ? .445 : .137);
          p.y = height * uv.y * min(1., .47 + .74 * power);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D flow;
        uniform float layer, time, power, wind;
        varying vec2 coord;
        void main() {
          float y = coord.y;
          float t = time * (.61 + layer * .054);
          float x = coord.x - .5 - .21 * wind * y * y;
          vec2 p = vec2(x, y) + layer * vec2(.317, .743);
          vec3 rising = texture2D(flow, p * vec2(.86, .57) - vec2(.037, .49) * t).rgb - .5;
          vec3 curl = texture2D(flow, p * vec2(1.53, .78) - vec2(-.021, .93) * t + .13 * rising.rg).rgb - .5;
          float drift = (.274 * rising.r + .155 * curl.g) * (.22 + y);
          float reach = abs(x + drift) * 2.;
          vec2 uv = vec2((x + drift) * 1.83, .27 * y - .25 * t + layer * .38);
          vec3 fuel = texture2D(flow, uv + .043 * curl.rb).rgb - .5;
          float taper = y + .72 * reach * reach;
          float heat = .584 - taper + 1.16 * fuel.r + .56 * rising.g + .22 * curl.b;
          heat += .087 * sin(53. * (x + drift) + 8. * rising.b + layer);
          float edge = smoothstep(-.077, .034, heat);
          float core = smoothstep(.01, .69, heat);
          float veil = exp(-8. * abs(heat)) * .28;
          float fade = smoothstep(0., .11, y) * (1. - smoothstep(.77, 1., y));
          fade *= 1. - smoothstep(.39, .492, abs(coord.x - .5));
          float alpha = (edge * (.67 + .33 * core) + veil) * fade * min(1., power * 1.26);
          vec3 color = mix(vec3(1., .065, .003), vec3(1.4, .75, .075), sqrt(core));
          color += vec3(.19, .46, .47) * core * core;
          alpha *= layer > 2.5 ? .49 : (layer > 1.5 ? .71 : .98);
          // 炭屑只在上升过程的中段发亮，循环回到焰根时已经熄灭。
          float cell = floor(coord.x * 9.);
          float age = fract(.91 * t + .417 * cell + layer * .13);
          float sparkX = .5 + .28 * sin(7. * age + cell + layer);
          vec2 d = vec2(fract(coord.x * 9.) - sparkX, y - age * .86);
          float spark = exp(-dot(d * d, vec2(2600., 16400.))) * sin(age * 3.14159);
          spark *= smoothstep(.58, .97, sin(cell * 61. + layer + floor(t * .91 + .417 * cell + layer * .13)));
          spark *= fade * min(1., power) * (1. - smoothstep(.27, .42, abs(x)));
          gl_FragColor = vec4(mix(color, vec3(1., .64, .22), spark), max(alpha, spark));
          #include <colorspace_fragment>
        }
      `,
    })
    const sheet = new Mesh(plane, material)
    sheet.position.set(0, i === 2 ? .615 : .569, depth)
    sheet.renderOrder = 1
    sheet.layers.enable(1)
    group.add(sheet)
  }
  return group
}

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
