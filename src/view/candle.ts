import {
  AdditiveBlending, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  PlaneGeometry, PointLight, ShaderMaterial, Uniform, Vector2,
} from 'three'

/** 把火焰下端固定在烛芯上。受风时上端弯曲，蓝色焰根随之露出。 */
export function createCandle(model: Group, light: PointLight, phase: number) {
  const sconce = model.getObjectByName(light.name === 'entry' ? 'EntryLantern' : 'WallLantern')!
  const intensity = light.intensity
  const wax = sconce.getObjectByName(sconce.name + '_Wax') as Mesh
  const surface = (wax.material as MeshStandardMaterial).clone()
  wax.material = surface
  const glow = new Uniform(1)
  const bend = new Uniform(0)
  const flameHeight = new Uniform(1)
  // 蜡壳靠近火苗时从内部透出暖光，蜡池表面的高光比侧面更集中。
  surface.onBeforeCompile = shader => {
    shader.uniforms.glow = glow
    shader.vertexShader = 'varying vec3 wax;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwax = position;')
    shader.fragmentShader = 'varying vec3 wax; uniform float glow;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.58, .21, 1. - smoothstep(.014, .026, length(wax.xz)));
      `)
      .replace('#include <opaque_fragment>', `
        float scatter = exp(min(0., (wax.y + .028) * 36.));
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        float relief = .68 + .32 * dot(n, normalize(vec3(.8, .44, .39)));
        vec3 waxLight = vec3(.62, .41, .217) * (.6 + .4 * scatter);
        outgoingLight = (waxLight + vec3(2.6, .71, .066) * glow * scatter) * relief
          + .22 * sqrt(min(outgoingLight, vec3(4., 2., 1.))) + .04 * n.y;
        #include <opaque_fragment>
      `)
  }
  const profile = [[0, 0], [4, 1], [8, 5], [9, 11], [8, 17], [6, 24], [4, 32], [2, 41], [.7, 48], [0, 52]]
  const flame = new Mesh(
    new LatheGeometry(profile.map(([r, y]) => new Vector2(r * .001, y * .001)), 24),
    new ShaderMaterial({
      uniforms: { glow, bend, flameHeight },
      transparent: true, depthWrite: false,
      vertexShader: `
        uniform float bend, flameHeight;
        varying float h, depth;
        void main() {
          h = position.y / .052;
          vec3 p = position;
          p.x += bend * h * h;
          p.z += .003 * sin(4. * h) * h;
          p.y *= flameHeight;
          vec4 eye = modelViewMatrix * vec4(p, 1.);
          depth = abs(dot(normalize(normalMatrix * normal), normalize(-eye.xyz)));
          gl_Position = projectionMatrix * eye;
        }
      `,
      fragmentShader: `
        varying float h, depth;
        uniform float glow;
        void main() {
          float rim = smoothstep(.0, .72, depth);
          float core = smoothstep(.04, .18, h) * (1. - smoothstep(.36, .98, h));
          vec3 c = mix(vec3(1., .32, .025), vec3(1., .94, .66), core * rim);
          c = mix(vec3(.21, .38, 1.), c, smoothstep(.01, .19, h));
          float alpha = (.37 + .63 * rim) * smoothstep(.0, .12, h) * (1. - smoothstep(.71, 1., h));
          gl_FragColor = vec4(c * glow, alpha);
          #include <colorspace_fragment>
        }
      `,
    }),
  )
  flame.position.set(.002, -.019, 0)
  flame.renderOrder = 2
  flame.layers.enable(1)
  sconce.add(flame)
  const halo = new Mesh(new PlaneGeometry(.32, .32), new ShaderMaterial({
    uniforms: { glow },
    blending: AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 offset;
      void main() {
        offset = uv * 2. - 1.;
        vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.);
        p.xy += position.xy;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      uniform float glow;
      varying vec2 offset;
      void main() {
        float r = length(offset);
        float alpha = .56 * exp(-r * 15.) + .23 * exp(-r * 4.5);
        gl_FragColor = vec4(1., .56, .14, (alpha - .003) * glow * (1. - smoothstep(.8, 1., r)));
      }
    `,
  }))
  halo.renderOrder = 3
  halo.layers.enable(1)
  sconce.add(halo)

  return (seconds: number, wind: number) => {
    const t = seconds + phase
    const gust = Math.sin(4.1 * t) * Math.cos(1.7 * t)
    const flicker = Math.sin(10.5 * t + gust) + .52 * Math.sin(18.9 * t)
    bend.value = .005 * gust + .002 * flicker + wind * (.011 + .008 * gust)
    flameHeight.value = 1 + .09 * gust + .047 * flicker - wind * .19
    glow.value = 1 + .045 * gust + (.022 + wind * .033) * flicker
    light.intensity = intensity * glow.value
  }
}
