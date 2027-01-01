import {
  AgXToneMapping,
  AdditiveBlending,
  Box3,
  Color,
  DoubleSide,
  Group,
  HemisphereLight,
  LinearMipmapLinearFilter,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshPhysicalMaterial,
  PCFShadowMap,
  PMREMGenerator,
  Texture,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  ShaderMaterial,
  SpotLight,
  TextureLoader,
  Uniform,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { loadIndirect } from './indirect.ts'
import { createWindowReflection } from './window.ts'
import { createWindowSnow } from '../effects/window-snow.ts'
import { createCurtain } from '../effects/curtain.ts'
import { createSnow, createWindowMist } from '../effects/weather.ts'
import { createCounterShadows } from './counter-shadows.ts'
import { createCombustion } from './combustion.ts'
import { createCandle } from './candle.ts'
import { fireFrame } from './fire-frame.ts'
import plan from './cabin.json'

/** 与 Blender 参考图同名的固定镜头。 */
export type CameraName = keyof typeof plan.cameras

/** 场景和动画由同一个游戏循环驱动。 */
export interface CabinView {
  /** 包含室内、室外和灯光。 */
  scene: Scene
  /** 可按玩家位置和朝向修改的第一人称相机。 */
  camera: PerspectiveCamera
  /** 用于设置帧回调和分辨率的 WebGL 渲染器。 */
  renderer: WebGLRenderer
  /** 按节点名称访问的木屋模型。 */
  model: Group
  /** 将相机放到指定的参考位置。 */
  frame(name: CameraName): void
  /** 同步入炉的柴量和当前这根柴已经燃烧的步数。 */
  setFuel(count: number, ticks: number): void
  /** 设置 0 到 1 的火势。 */
  setFire(strength: number, draft?: number): void
  /** 设置窗扇的目标开合状态。 */
  setWindow(open: boolean): void
  /** 按室温调整窗雾和地面积雪的融化速度。 */
  setTemperature(roomC: number): void
  /** 降低或恢复绘制分辨率。相机视野和操作位置保持在屏幕原处。 */
  setLowQuality(enabled: boolean): void
  /** 按游戏经过的秒数推进炉火和窗扇动画。 */
  update(delta: number): void
  /** 用当前相机绘制一帧。 */
  render(): void
}

/** 创建室内灯光，返回需要随火势和器具位置更新的灯。 */
function addLighting(scene: Scene, renderer: WebGLRenderer) {
  // 微弱天光照亮屋内的背光面，三盏固定灯的反弹光由采样网格提供。
  scene.add(new HemisphereLight('#dfedff', '#cea67e', 0.108))

  function point(name: keyof typeof plan.lights, strength: number, distance: number) {
    const source = plan.lights[name]
    const light = new PointLight(source.color, strength, distance)
    light.position.fromArray(source.position)
    light.name = name
    scene.add(light)
    return light
  }
  point('moon', 10.4, 5.1)
  function fixture(name: 'desk' | 'entry' | 'wall') {
    const { intensity, reach } = plan.lights[name]
    return point(name, intensity, reach)
  }
  const desk = fixture('desk')
  // 黄铜灯罩把主要光束收在手磨附近，桌角只接到散射光。
  const beam = new SpotLight(desk.color, 4.8, 1.95, 0.98, 0.8)
  beam.position.copy(desk.position)
  beam.target.position.fromArray(plan.anchors.Grinder)
  scene.add(beam, beam.target)
  const wall = fixture('wall')
  const entry = fixture('entry')

  const fire = point('fire', 0, 7)
  // 火柴和炉火在熄灭时只把亮度归零。光源个数变化会触发整屋材质重新编译。
  const match = new PointLight('#ffc16e', 0, .8)
  match.name = 'MatchGlow'
  scene.add(match)
  // 每盏灯单独缓存投影。改变火光亮度时可以复用家具的阴影。
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  for (const light of [fire, entry, wall, desk, beam]) {
    light.castShadow = true
    const shadow = light.shadow
    shadow.autoUpdate = false
    shadow.needsUpdate = true
    shadow.camera.near = 0.05
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias = 0.003
    shadow.bias = -0.00035
    shadow.radius = 5.2
    shadow.intensity = light === fire ? 0.72 : 0.94
  }
  return { desk, beam, entry, wall, fire, coals: point('coals', 0, 2.8) }
}

/** 在海平面下方拍一次冰壁。水面按玩家的视线重投影，转头和走动都只绘制主场景。 */
function makeSea(renderer: WebGLRenderer, model: Group, waves: Texture, time: Uniform<number>) {
  const glacier = model.getObjectByName('Glacier')!
  const camera = new PerspectiveCamera(54, 1.6, 1, 120)
  camera.position.y = 2 * glacier.position.y - plan.cameras.entry.position[1]
  camera.setViewOffset(1600, 1000, 0, 0, 1600, 500)
  const reflection = new WebGLRenderTarget(1024, 320, {
    generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  })
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(reflection)
  renderer.render(glacier, camera)
  renderer.setRenderTarget(previous)

  return new ShaderMaterial({
    toneMapped: false,
    uniforms: {
      waves: { value: waves }, time,
      reflection: { value: reflection.texture },
      projection: { value: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse) },
      cliffZ: { value: new Box3().setFromObject(glacier).getCenter(new Vector3()).z },
    },
    vertexShader: `
      varying vec3 surface;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        surface = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform sampler2D waves, reflection;
      uniform float time, cliffZ;
      uniform mat4 projection;
      varying vec3 surface;

      void main() {
        vec2 uv = surface.xz * .073;
        vec2 swell = texture2D(waves, uv * .46 + time * vec2(.002, -.003)).rg - .5;
        vec2 ripple = texture2D(waves, uv + time * vec2(-.005, .008) + .043 * swell).rg - .5;
        vec2 breeze = texture2D(waves, uv.yx * vec2(2.8, 1.7) + time * vec2(.009, .004)).gr - .5;
        vec2 slope = .64 * swell + ripple + .68 * breeze;
        float crest = smoothstep(-.1, .16, slope.y + .53 * slope.x);
        vec3 eye = cameraPosition;
        eye.y = 2. * surface.y - eye.y;
        vec3 ray = surface - eye;
        float offshore = smoothstep(13., 48., length(ray.xz));

        // 将反射光线延伸到冰壁，再投到拍摄它的相机上。远离水线的倒影更分散。
        vec3 hit = eye + ray * ((cliffZ - eye.z) / min(ray.z, -.01));
        vec4 clip = projection * vec4(hit, 1.);
        vec2 coord = clip.xy / clip.w * .5 + .5;
        float spread = smoothstep(.14, .73, coord.y);
        coord += slope * mix(vec2(.062, .21), vec2(.24, .84), spread);
        vec3 ice = textureLod(reflection, coord, 1.24 + 2.9 * spread).rgb;
        ice *= 1. - smoothstep(.72, 1., coord.y);

        vec3 dusk = mix(vec3(.0015, .006, .025), vec3(.006, .024, .068), offshore);
        vec3 sea = dusk * (.56 + .74 * crest) + vec3(.015, .044, .082) * pow(crest, 6.);
        sea += ice * offshore * (.17 + .57 * crest);
        gl_FragColor = vec4(sea, 1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** 把共用网格的法线转到世界坐标，让各处树冠朝同一侧受光。 */
function makeSnow(noise: Texture) {
  return new ShaderMaterial({
    side: DoubleSide,
    vertexColors: true,
    uniforms: { grain: { value: noise } },
    vertexShader: `
      varying vec3 tint, point;
      void main() {
        vec4 p = vec4(position, 1.);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          mat3 axes = mat3(instanceMatrix);
          n /= vec3(dot(axes[0], axes[0]), dot(axes[1], axes[1]), dot(axes[2], axes[2]));
          n = axes * n;
        #endif
        point = (modelMatrix * p).xyz;
        float light = max(0., dot(normalize(mat3(modelMatrix) * n), normalize(vec3(-.65, 1., .36))));
        tint = color.rgb * (vec3(.021, .053, .132) + light * vec3(.092, .213, .455));
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }
    `,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec3 tint, point;
      void main() {
        // 用固定的世界坐标取样，让雪面颗粒在走动时留在原处。
        vec2 uv = point.xz + vec2(.68, -.87) * point.y;
        vec2 wind = mat2(.64, .77, -.77, .64) * uv;
        float grains = texture2D(grain, wind * vec2(2.7, 1.31)).g - .5;
        float drifts = texture2D(grain, uv.yx * vec2(.43, .21)).r - .5;
        gl_FragColor = vec4(tint * (1. + 1.1 * grains + .63 * drifts), 1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** 用冰壁和山脊的顶点色区分厚薄。视线越贴近断面，冰棱的反光越亮。 */
function makeIce(noise: Texture) {
  return new ShaderMaterial({
    vertexColors: true,
    uniforms: { grain: { value: noise } },
    vertexShader: `
      varying vec3 tint, point, direction;
      void main() {
        point = (modelMatrix * vec4(position, 1.)).xyz;
        direction = mat3(modelMatrix) * normal;
        tint = color.rgb;
        gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec3 tint, point, direction;
      void main() {
        vec2 uv = point.xy + point.z * vec2(.42, -.37);
        float frost = texture2D(grain, uv * vec2(.58, .19)).g - .5;
        float seam = texture2D(grain, uv * vec2(.16, .07)).r - .5;
        float rim = 1. - abs(dot(normalize(direction), normalize(cameraPosition - point)));
        vec3 ice = tint * (.91 + .56 * rim * rim + frost + seam);
        gl_FragColor = vec4(ice, 1.);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** 设置室内材质和月光下的窗景。冰壁着色完成后再生成倒影。 */
function setSurfaces(model: Group, time: Uniform<number>, renderer: WebGLRenderer) {
  let contact: MeshBasicMaterial | undefined
  const sea = model.getObjectByName('Water_Sea') as Mesh
  const waves = (sea.material as MeshStandardMaterial).normalMap!
  waves.anisotropy = 2
  const snow = makeSnow(waves)
  const ice = makeIce(waves)
  const coatings = new Map<MeshStandardMaterial, MeshPhysicalMaterial>()
  const fixed = new Set([
    'Stove', 'Chair', 'HearthCarrier', 'SideStump', 'Block', 'SupplyBench', 'CoffeeCounter', 'WoodRack', 'Entrance', 'Towel', 'Trivet', 'HandMill', 'PaperStack',
  ])
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const surface = node.material as MeshStandardMaterial
    const parent = node.parent!.name
    const plate = parent.endsWith('Lantern') && surface.name === 'Pine'
    node.castShadow = (plate || fixed.has(parent)) && !surface.transparent && surface.name !== 'Ember'
    const exterior = ['Ice', 'Fir', 'Sky', 'Sea'].includes(surface.name)
    node.receiveShadow = !exterior && !surface.transparent
    if (!exterior && surface.name !== 'WindowGlass') node.layers.enable(1)
    // 同一种布或瓷器共用一份分层材质。瓷釉的高光与下层陶土分开计算。
    const fabric = ['Wool', 'Rug', 'Linen', 'Flax', 'Selvedge', 'Twill'].includes(surface.name)
    if (fabric || surface.name === 'Enamel' || surface.name === 'Stoneware') {
      let coating = coatings.get(surface)
      if (!coating) {
        coating = new MeshPhysicalMaterial()
        // 标准材质的 copy 会重建着色器宏。保留物理材质的宏才能启用釉面和织物反光。
        const defines = coating.defines
        MeshStandardMaterial.prototype.copy.call(coating, surface)
        coating.defines = defines
        if (fabric) {
          coating.sheen = surface.name === 'Linen' ? .24 : .57
          coating.sheenColor.set(surface.name === 'Rug' ? '#995846' : '#d6b898')
          coating.sheenRoughness = .77
          if (coating.map) coating.map.anisotropy = 8
          if (surface.name === 'Rug') {
            coating.normalMap!.repeat.set(16, 9)
            coating.roughnessMap!.repeat.set(16, 9)
          }
        } else {
          coating.clearcoat = surface.name === 'Enamel' ? .63 : .46
          coating.clearcoatRoughness = surface.name === 'Enamel' ? .113 : .158
          coating.clearcoatNormalMap = surface.normalMap
          coating.clearcoatNormalScale.setScalar(.44)
        }
        coatings.set(surface, coating)
      }
      node.material = coating
    }
    switch (surface.name) {
      case 'Worktop':
      case 'Footpath':
      case 'Floorboards':
      case 'Cladding':
      case 'Pine':
        surface.color.set('#c9d9e7')
        surface.map!.anisotropy = 8
        surface.normalMap!.anisotropy = 4
        surface.roughnessMap!.anisotropy = 4
        break
      case 'EndGrain':
        surface.map!.anisotropy = 4
        break
      case 'Filament':
        surface.emissive.set('#ffb04d')
        surface.emissiveIntensity = 38
        break
      case 'Ice':
        node.material = ice
        break
      case 'Fir':
        node.material = snow
        break
      case 'StoveGlass':
        // 烟垢遮住边角的透射光，积碳越厚的地方反光越弱。
        surface.forceSinglePass = true
        surface.depthWrite = false
        node.renderOrder = 3
        surface.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            float soot = smoothstep(.035, .92, diffuseColor.a);
            soot = .045 + .87 * sqrt(soot);
            float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 5.);
            vec3 reflected = reflectedLight.indirectSpecular + min(reflectedLight.directSpecular, vec3(.13));
            reflected *= (1. - .86 * soot);
            float alpha = clamp(soot + rim * .65 + length(reflected) * .68, .055, .97);
            vec3 dust = diffuseColor.rgb * (.08 + .52 * soot);
            gl_FragColor = vec4(.064 * totalDiffuse + dust + reflected / alpha, alpha);
          `)
        }
        break
      case 'WindowGlass':
      case 'Glass':
      case 'Bulb':
      case 'JarGlass':
        surface.depthWrite = false
        surface.forceSinglePass = true
        node.renderOrder = surface.name === 'JarGlass' ? 4 : 3
        // 透明度只削弱透过玻璃看到的底色。掠射角的镜面反射单独保留。
        surface.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
            float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 5.);
            // 将点光源在玻璃上的亮斑限制到可辨认的范围，避免盖住灯丝。
            vec3 spec = reflectedLight.indirectSpecular + min(reflectedLight.directSpecular, vec3(.19));
            float alpha = clamp(diffuseColor.a + rim * .56 + length(spec) * .48, .025, .74);
            gl_FragColor = vec4(totalDiffuse * .065 + spec / alpha, alpha);
          `)
        }
        break
      case 'Paper':
        // 褶皱相互遮挡，写入深度后只显示离相机最近的纸面。
        surface.transparent = false
        surface.depthWrite = true
        break
      case 'Contact':
        // 阴影贴片只压暗接触处，不能反射火光。
        contact ??= new MeshBasicMaterial({ map: surface.map, transparent: true, depthWrite: false })
        node.material = contact
        break
      case 'Sky':
        node.material = new MeshBasicMaterial({ map: surface.emissiveMap, color: new Color(.76, .76, .88), toneMapped: false })
        break
    }
  })
  sea.material = makeSea(renderer, model, waves, time)
}

/** 在手冲台灯的灯丝周围绘制柔光，灯罩会遮住上方的光晕。 */
function addBulbGlow(model: Group) {
  const plane = new PlaneGeometry(.167, .167)
  const glow = new ShaderMaterial({
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    vertexShader: `
      varying vec2 offset;
      void main() {
        offset = uv * 2. - 1.;
        vec4 center = modelViewMatrix * vec4(0., 0., 0., 1.);
        center.xy += position.xy;
        gl_Position = projectionMatrix * center;
      }
    `,
    fragmentShader: `
      varying vec2 offset;
      void main() {
        float r = dot(offset, offset);
        float halo = .43 * exp(-11. * r) + .19 * exp(-4. * r);
        gl_FragColor = vec4(1., .64, .21, halo * (1. - smoothstep(.6, 1., r)));
      }
    `,
  })
  const coil = model.getObjectByName('DeskLamp_Filament') as Mesh
  const light = new Mesh(plane, glow)
  coil.geometry.computeBoundingBox()
  coil.geometry.boundingBox!.getCenter(light.position)
  light.renderOrder = 2
  light.layers.enable(1)
  coil.add(light)
}

/** 在固定灯点亮后拍下室内。玻璃和金属按各自的粗糙度反射窗框和暖灯。 */
function reflectRoom(scene: Scene, model: Group, renderer: WebGLRenderer) {
  const probe = new PMREMGenerator(renderer)
  const reflection = probe.fromScene(scene, 0, 0.08, 230, { position: new Vector3(-0.45, 1.57, -0.28) })
  probe.dispose()
  scene.environment = reflection.texture
  scene.environmentIntensity = .29
  const strengths = new Map([
    ['Brass', 2.58], ['Pewter', 1.86], ['Steel', 2.67], ['Iron', 1.47],
    ['Coffee', 2.62], ['Stoneware', 1.32], ['Enamel', 1.28], ['Glass', .86], ['StoveGlass', 2.04], ['Bulb', 2.18],
    ['JarGlass', 2.19], ['WindowGlass', 1.33], ['Worktop', .61], ['Floorboards', .46],
  ])
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const strength = strengths.get(node.material.name)
    if (strength === undefined) return
    node.material.envMap = reflection.texture
    node.material.envMapIntensity = strength
    node.material.needsUpdate = true
  })
}

/** 加载 GLB 和火焰贴图。调用方在游戏循环中依次更新和绘制场景。 */
export async function createCabin(canvas: HTMLCanvasElement): Promise<CabinView> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = AgXToneMapping
  renderer.toneMappingExposure = 1.09
  const scene = new Scene()
  scene.background = new Color('#08132e')
  const camera = new PerspectiveCamera(54, 1, 0.028, 240)
  const directory = `${import.meta.env.BASE_URL}cabin/`
  const [gltf, texture, indirect] = await Promise.all([
    new GLTFLoader().loadAsync(`${directory}cabin.glb`),
    new TextureLoader().loadAsync(`${directory}flame.png`),
    loadIndirect(`${directory}indirect.bin`),
  ])
  const model = gltf.scene
  for (const name of ['WetGrounds', 'CoffeeGrounds', 'CoffeeInCup']) model.getObjectByName(name)!.visible = false
  scene.add(model, indirect)
  const sash = model.getObjectByName('WindowSash')!
  const curtain = createCurtain(model.getObjectByName('Curtain_Flax') as Mesh)
  const { desk, beam, entry, wall, fire, coals } = addLighting(scene, renderer)
  // 拍摄室内反射时，炉膛里只有冷炭。柴和火绒的显隐由游戏状态控制。
  const fuels = ['FireLog1', 'FireLog2', 'FireLog3', 'FireTinder'].map(name => model.getObjectByName(name)!)
  for (const fuel of fuels) fuel.visible = false
  const sceneTime = new Uniform(0)
  setSurfaces(model, sceneTime, renderer)
  const firebox = createCombustion(model, texture, sceneTime)
  addBulbGlow(model)
  const entryCandle = createCandle(model, entry, 0)
  const wallCandle = createCandle(model, wall, 7.8)
  reflectRoom(scene, model, renderer)
  scene.children.forEach(node => {
    if ('isLight' in node) node.layers.enable(1)
  })
  const updateShadows = createCounterShadows(model, desk, beam)
  const reflectWindow = createWindowReflection(scene, model, renderer)
  const snow = createSnow(scene)
  const indoors = createWindowSnow(scene, sash)
  const fog = createWindowMist(sash)
  let snowPixels = 900
  let lowQuality = false
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let view = plan.cameras.entry
  let elapsed = 0
  let fireStrength = 0
  let visibleFire = 0
  let draft = 0
  let roomC = 12
  let mist = 0.29
  let windowAngle = 0

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    const pixelRatio = Math.min(window.devicePixelRatio, 1.5) * (lowQuality ? 0.7 : 1)
    renderer.setDrawingBufferSize(width, height, pixelRatio)
    snowPixels = height * renderer.getPixelRatio()
    camera.aspect = width / height
    // 窄窗口要同时看见炉膛和左窗，超窄时限制广角畸变。
    const lens = Math.tan(MathUtils.degToRad(view.fov / 2)) * Math.max(1, 1.53 / camera.aspect)
    camera.fov = Math.min(106, MathUtils.radToDeg(2 * Math.atan(lens)))
    camera.updateProjectionMatrix()
  }
  function frame(name: CameraName) {
    view = plan.cameras[name]
    camera.position.fromArray(view.position)
    camera.lookAt(view.target[0], view.target[1], view.target[2])
    resize()
  }
  new ResizeObserver(resize).observe(canvas)
  frame('entry')
  // 窗中倒影使用线性色彩空间。加载时分别绘制倒影和屏幕画面，预热两种着色程序。
  fuels[0].visible = true
  firebox.sheets.visible = true
  renderer.setScissor(0, 0, 1, 1)
  renderer.setScissorTest(true)
  try {
    // 窗扇打开时玻璃会切换材质，让这套材质和室内雪一起参与预热。
    sash.rotation.y = .01
    indoors.warmup(() => {
      reflectWindow(camera, false)
      renderer.render(scene, camera)
    })
    sash.rotation.y = 0
    reflectWindow(camera, false)
    renderer.render(scene, camera)
  } finally {
    sash.rotation.y = 0
    renderer.setScissorTest(false)
    firebox.sheets.visible = false
    for (const fuel of fuels) fuel.visible = true
  }
  return {
    scene, camera, renderer, model, frame,
    setFuel: firebox.setFuel,
    setFire(strength, nextDraft = 0) {
      fireStrength = MathUtils.clamp(strength, 0, 1)
      draft = nextDraft
    },
    setWindow(open) {
      windowAngle = open ? MathUtils.degToRad(65) : 0
    },
    setTemperature(temperature) {
      roomC = temperature
    },
    setLowQuality(enabled) {
      lowQuality = enabled
      resize()
    },
    update(delta) {
      const reduce = reducedMotion.matches
      if (!reduce) elapsed += delta
      sceneTime.value = elapsed
      entryCandle(elapsed, reduce ? 0 : draft)
      wallCandle(elapsed, reduce ? 0 : draft)
      visibleFire = reduce ? fireStrength : MathUtils.damp(visibleFire, fireStrength, 10, delta)
      if (visibleFire < 0.001) visibleFire = 0
      const strength = fireFrame(visibleFire, elapsed)
      fire.intensity = strength.light * 3.95
      coals.intensity = strength.light * 0.064
      firebox.update(strength.flame, strength.ember, draft, delta)
      sash.rotation.y = reduce ? windowAngle : MathUtils.damp(sash.rotation.y, windowAngle, 9, delta)
      const opening = MathUtils.smoothstep(sash.rotation.y, .005, MathUtils.degToRad(65))
      curtain(elapsed, reduce ? 0 : opening, draft)
      snow(elapsed, snowPixels)
      indoors(delta, windowAngle > 0 ? opening : 0, draft, roomC, snowPixels, reduce)
      const warmth = MathUtils.clamp((roomC - 12) / 16, 0, 1)
      const targetMist = windowAngle > 0 ? 0.06 : 0.31 + warmth * 0.21
      mist = reduce ? targetMist : MathUtils.damp(mist, targetMist, 1.6, delta)
      fog(mist, warmth)
    },
    render() {
      updateShadows()
      reflectWindow(camera, lowQuality)
      renderer.render(scene, camera)
    },
  }
}
