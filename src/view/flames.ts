import {
  AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Group,
  Mesh, PlaneGeometry, Points, RepeatWrapping, ShaderMaterial, type Texture, type Uniform,
} from 'three'

/** 用炉膛内的三维位置计算火星轨迹。只有迸起的一小段时间会发亮。 */
function sparks(time: Uniform<number>, power: Uniform<number>, wind: Uniform<number>) {
  const seeds: number[] = []
  for (let i = 0; i < 46; i++) seeds.push((i * .61803) % 1, (i * .28271) % 1, (i * .75488) % 1)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3))
  const particles = new Points(geometry, new ShaderMaterial({
    uniforms: { time, power, wind },
    blending: AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time, power, wind;
      varying float intensity;
      void main() {
        float clock = time * (.47 + .54 * position.z) + position.x;
        float age = fract(clock);
        float gust = fract(52.982 * fract(dot(position.xz, vec2(56.87, 7.91)) + floor(clock) * .311));
        intensity = smoothstep(.78, .97, gust) * smoothstep(.0, .09, age)
          * (1. - smoothstep(.25, .81, age)) * min(1., power);
        vec3 p = vec3((position.x - .5) * .47, .614, (position.z - .38) * .38);
        p.x += .034 * sin(8. * age + 32. * position.y) + wind * age * .085;
        p.y += age * (.34 + .39 * position.y) * (1.24 - .38 * age);
        p.z += age * .042;
        vec4 eye = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp((4. + 5. * position.z) / -eye.z, 1., 15.);
      }
    `,
    fragmentShader: `
      varying float intensity;
      void main() {
        vec2 p = gl_PointCoord - .5;
        float ember = exp(-dot(p * p, vec2(125., 21.)));
        gl_FragColor = vec4(1., .55, .12, intensity * ember);
      }
    `,
  }))
  particles.frustumCulled = false
  particles.renderOrder = 2
  particles.layers.enable(1)
  return particles
}

/** 沿木柴前后两侧布置弯曲的焰面。每层随上升气流扭转，柴身按实际深度遮挡火苗。 */
export function flameSheets(flow: Texture, time: Uniform<number>, power: Uniform<number>, wind: Uniform<number>) {
  const group = new Group()
  group.visible = false
  flow.wrapS = flow.wrapT = RepeatWrapping
  const plane = new PlaneGeometry(1, 1, 30, 15)
  // 炉后有较长的火舌，前排沿斜放的劈柴升起，炉排只留几簇短焰。
  const layers = [
    [0, .59, -.156, .689, .592, .055],
    [.018, .60, -.026, .644, .64, -.13],
    [-.038, .612, .049, .633, .539, -.47],
    [.006, .596, .16, .61, .36, -.43],
    [.006, .56, .245, .577, .18, -.16],
  ]
  for (const [i, [x, y, z, width, height, slope]] of layers.entries()) {
    const sheet = new Mesh(plane, new ShaderMaterial({
      name: 'Flame',
      uniforms: { flow: { value: flow }, time, power, wind, layer: { value: i }, slope: { value: slope } },
      transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
      vertexShader: `
        uniform float layer, slope, power, time, wind;
        varying vec2 coord;
        void main() {
          coord = uv;
          float h = uv.y;
          float sway = sin(7. * h - 3.7 * time + 2.1 * layer);
          vec3 p = position;
          p.y = h * min(1., .30 + .77 * power);
          p.z = slope * p.x * .62 + .032 * sin(12. * p.x + 1.83 * layer + 3.2 * h)
              + h * (.05 * sway - .028 * layer);
          p.x += h * (.032 * sway + .095 * h * wind);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D flow;
        uniform float layer, time, power;
        varying vec2 coord;

        void main() {
          float h = coord.y;
          float x = coord.x - .5;
          float t = time * (.58 + .041 * layer);
          vec2 seed = layer * vec2(.413, .721);
          // 低频热流决定火舌朝向。细涡随高度加速，撕开顶端的亮边。
          vec2 uv = vec2(x, log(1. + h * 1.64)) + seed;
          vec3 roll = texture2D(flow, uv * vec2(.76, .59) - t * vec2(.017, .49)).rgb - .5;
          vec2 bent = uv + (.064 + .19 * h) * roll.rg;
          vec3 curl = texture2D(flow, bent * vec2(1.39, .9) - t * vec2(-.028, .87)).rgb - .5;
          float drift = (.22 + h) * (.27 * roll.r + .117 * curl.g);
          vec2 eddy = vec2(x + drift, uv.y - t * .97) + seed + .052 * curl.rb;
          vec3 turbulent = texture2D(flow, eddy * vec2(2.12, .61)).rgb - .5;
          float detail = texture2D(flow, eddy * vec2(4.7, 1.44) + .081 * turbulent.rg).g - .5;
          // 不同位置的木材间歇放出可燃气体。焰根的变化慢于沿焰面升起的气流。
          vec3 gas = texture2D(flow, vec2((x + drift) * 1.38, h * .16 - t * .122) + seed).rgb - .5;
          float reach = abs(x + .48 * drift);
          float rim = 1. - smoothstep(.385, .497, abs(x));
          float density = .42 + .11 * power - h - 2.23 * reach * reach
              + 1.06 * gas.r + .71 * roll.g + .38 * curl.b + .31 * turbulent.r + .13 * detail;
          float fold = abs(turbulent.g + .41 * curl.r + .21 * detail);
          float envelope = smoothstep(-.044, .024, density);
          float edge = exp(-abs(density - .038) * 19.);
          float filament = exp(-fold * 21.) * smoothstep(.04, .24, h);
          float hot = smoothstep(-.05, .49, density + .49 * turbulent.b + .12 * detail);
          float heat = clamp(.72 * hot + .22 * filament + .22 * edge + .16 * roll.r, 0., 1.);
          vec3 color = mix(vec3(1., .025, .001), vec3(1.28, .29, .009), smoothstep(0., .39, heat));
          color = mix(color, vec3(1.45, 1.23, .54), smoothstep(.31, .85, heat));
          // 贴近炭缝的薄焰偏蓝。高温区域叠出亮黄，边缘只留下淡淡的橙色。
          float foot = (1. - smoothstep(.01, .15, h + .062 * curl.r)) * (1. - hot * .73);
          color = mix(color, vec3(.13, .29, .82), foot);
          float veil = exp(-7.5 * abs(density)) * .21;
          float alpha = envelope * (.37 + .75 * heat + .18 * filament) + .16 * edge + veil;
          float fade = smoothstep(.0, .075, h) * (1. - smoothstep(.78, .99, h)) * rim;
          alpha *= fade * min(1., power * 1.34) * (1. - .109 * layer);
          gl_FragColor = vec4(color, min(.98, alpha));
          #include <colorspace_fragment>
        }
      `,
    }))
    sheet.position.set(x, y, z)
    sheet.scale.set(width, height, 1)
    sheet.renderOrder = 1
    sheet.layers.enable(1)
    group.add(sheet)
  }
  group.add(sparks(time, power, wind))
  return group
}
