import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  type Object3D,
} from 'three'

/** 在屋外绘制不同高度和深度的雪花。雪粒在同一个绘制调用中更新。 */
export function createSnow(parent: Object3D) {
  const seeds = new Float32Array(820 * 3)
  let seed = 29
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    seeds[i] = seed / 4294967296
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, pixels: { value: 900 } },
    vertexShader: `
      uniform float time;
      uniform float pixels;
      varying float shade;
      void main() {
        vec3 seed = position;
        float shift = time * (0.37 + seed.z * 0.52);
        float sway = sin(time * (0.72 + seed.x) + seed.y * 29.0) * 0.38;
        vec3 flake = vec3(
          mod(seed.x * 25.0 + shift + sway, 25.0) - 12.5,
          mod(seed.y * 8.5 - time * (0.48 + seed.x * 0.72), 8.5) - 0.21,
          -3.45 - seed.z * 17.0
        );
        vec4 eye = modelViewMatrix * vec4(flake, 1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(pixels * (0.019 + 0.031 * seed.y) / max(-eye.z, 0.25), 1.0, 7.0);
        shade = (0.37 + 0.57 * seed.x) * (0.92 - 0.44 * seed.z);
      }
    `,
    fragmentShader: `
      varying float shade;
      void main() {
        float edge = length((gl_PointCoord - 0.5) * vec2(1.2, 1.0));
        gl_FragColor = vec4(0.53, 0.70, 0.94, shade * (1.0 - smoothstep(0.12, 0.52, edge)));
        #include <colorspace_fragment>
      }
    `,
  })
  const points = new Points(geometry, material)
  // 顶点存的是随机数，包围球无法代表着色器计算出的雪域。
  points.frustumCulled = false
  parent.add(points)
  return (seconds: number, height: number) => {
    material.uniforms.time.value = seconds
    material.uniforms.pixels.value = height
  }
}

/** 在窗扇内侧画出随温度和通风变化的霜迹与水雾。 */
export function createWindowMist(sash: Object3D) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { mist: { value: 0.18 }, tint: { value: new Color('#afcbdf') } },
    vertexShader: `
      varying vec2 pane;
      void main() {
        pane = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float mist;
      uniform vec3 tint;
      varying vec2 pane;
      void main() {
        float edge = min(min(pane.x, 1.0 - pane.x), min(pane.y, 1.0 - pane.y));
        float wave = sin(pane.x * 53.0 + cos(pane.y * 28.0) * 2.7) * 0.022;
        float grain = fract(sin(dot(floor(pane * 370.0), vec2(28.753, 82.517))) * 14938.3);
        float frost = 1.0 - smoothstep(0.003, 0.105, edge + wave - grain * 0.018);
        float breath = (1.0 - smoothstep(0.0, 0.53, pane.y)) * (0.4 + grain * 0.2);
        gl_FragColor = vec4(tint, mist * (0.67 * frost + 0.26 * breath));
        #include <colorspace_fragment>
      }
    `,
  })
  const plane = new Mesh(new PlaneGeometry(1.13, 1.17), material)
  plane.position.set(0.601, 0.632, 0.012)
  plane.renderOrder = 1
  sash.add(plane)
  return (amount: number, warmth: number) => {
    material.uniforms.mist.value = amount
    const tint: Color = material.uniforms.tint.value
    tint.setRGB(0.40 + warmth * 0.23, 0.60 + warmth * 0.02, 0.80 - warmth * 0.18)
  }
}
