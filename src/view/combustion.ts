import {
  DoubleSide, Group, MathUtils, Mesh, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, ShaderMaterial, Texture, Uniform,
} from 'three'

/** 根据上升气流扭动火舌。火焰从炭缝间升起，靠近顶部时分离成细小的亮边。 */
function flameSheets(flow: Texture, time: Uniform<number>, power: Uniform<number>, wind: Uniform<number>) {
  const group = new Group()
  group.visible = false
  flow.wrapS = flow.wrapT = RepeatWrapping
  const plane = new PlaneGeometry(.712, 1, 20, 1)
  // 将各层弯成浅弧，从侧面看时火苗也会绕到柴的两侧。
  for (const [i, depth] of [-.145, -.016, .114, .206].entries()) {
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
          float height = layer < 1.5 ? .59 : (layer < 2.5 ? .395 : .164);
          p.y = height * uv.y * min(1., .32 + .72 * power);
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
          float heat = .485 - taper + 1.16 * fuel.r + .56 * rising.g + .22 * curl.b;
          heat += .087 * sin(53. * (x + drift) + 8. * rising.b + layer);
          float edge = smoothstep(-.077, .034, heat);
          float core = smoothstep(.01, .69, heat);
          float veil = exp(-8. * abs(heat)) * .28;
          float fade = smoothstep(0., .11, y) * (1. - smoothstep(.77, 1., y));
          fade *= 1. - smoothstep(.39, .492, abs(coord.x - .5));
          float alpha = (edge * (.67 + .33 * core) + veil) * fade * min(1., power * 1.26);
          vec3 color = mix(vec3(1., .065, .003), vec3(1.4, .58, .029), sqrt(core));
          color += vec3(.15, .34, .39) * core * core;
          alpha *= layer > 2.5 ? .63 : .94;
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

/** 柴皮和劈面共用炉内坐标，跨过木纹接缝的炭化区域能连成一片。 */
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
        vec2 coords = vec2(wood.x * 1.38 + wood.z * .84, wood.y * 6.9 - wood.z * 4.37);
        vec3 patchiness = texture2D(grain, coords * vec2(1.36, .73)).rgb - .5;
        coords += .059 * patchiness.rg;
        vec3 fissure = texture2D(cracks, coords).rgb;
        vec3 ash = texture2D(crust, coords).rgb;
        float contact = .78 - 2.62 * abs(wood.x) - .68 * abs(wood.z) + 1.67 * patchiness.b;
        contact += .22 * sin(wood.x * 34. + wood.z * 9.);
        float charred = burn * smoothstep(.0, .47, burn * .71 + .36 * contact + ash.r - .29);
        diffuseColor.rgb = mix(diffuseColor.rgb * .28, ash * .033, charred);
      `)
      .replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += heat * charred * smoothstep(.16, .89, contact)
          * (fissure * vec3(4.9, 1.77, .59) + vec3(.115, .003, .0002));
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
  bed.emissive.setRGB(1, .51, .26)
  bed.emissiveIntensity = 0
  bed.onBeforeCompile = shader => {
    shader.uniforms.fireTime = time
    shader.fragmentShader = 'uniform float fireTime;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float pulse = sin(23. * vMapUv.x + 17. * vMapUv.y + fireTime * 1.87);
        totalEmissiveRadiance += emissive * vec3(.062, .0023, .0001);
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
    /** 在火势改变后调节火焰和炭缝。熄火时让余烬逐渐冷却。 */
    update(flame: number, ember: number, draft: number, dt: number) {
      sheets.visible = flame > .005
      power.value = flame
      wind.value = draft
      heat.value = MathUtils.damp(heat.value, ember, ember > heat.value ? 2.7 : 1.3, dt)
      if (heat.value < .001) heat.value = 0
      bed.emissiveIntensity = heat.value * 8.6
      for (const { log, burn } of logs) {
        if (!log.visible) burn.value = 0
        else if (ember > 0) burn.value = MathUtils.damp(burn.value, 1, .77, dt)
      }
    },
  }
}
