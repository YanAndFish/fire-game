import {
  AgXToneMapping,
  Color,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PMREMGenerator,
  Texture,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  ShaderMaterial,
  SpotLight,
  SRGBColorSpace,
  TextureLoader,
  Uniform,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createSnow, createWindowMist } from '../effects/weather.ts'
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
  /** 设置 0 到 1 的火势。 */
  setFire(strength: number, draft?: number): void
  /** 设置窗扇的目标开合状态。 */
  setWindow(open: boolean): void
  /** 设置室温，用于调整窗玻璃的冷暖与雾气。 */
  setTemperature(roomC: number): void
  /** 降低或恢复绘制分辨率。相机视野和操作位置保持在屏幕原处。 */
  setLowQuality(enabled: boolean): void
  /** 按游戏经过的秒数推进炉火和窗扇动画。 */
  update(delta: number): void
  /** 用当前相机绘制一帧。 */
  render(): void
}

/** 装好室内固定灯和炉火光源，返回两盏随火势变化的点光。 */
function addLighting(scene: Scene, renderer: WebGLRenderer) {
  // 木墙反弹暖光。蓝光只从窗前进入，随距离衰减。
  scene.add(new HemisphereLight('#ffe0bf', '#a8765a', 0.29))

  // 给铁器和玻璃补一层柔和的室内反射。
  const room = new RoomEnvironment()
  const environment = new PMREMGenerator(renderer)
  scene.environment = environment.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.026
  room.dispose()
  environment.dispose()

  function point(name: keyof typeof plan.lights, strength: number, distance: number) {
    const source = plan.lights[name]
    const light = new PointLight(source.color, strength, distance)
    light.position.fromArray(source.position)
    scene.add(light)
    return light
  }
  point('moon', 10.4, 5.1)
  const desk = point('desk', 1.32, 4.4)
  // 黄铜灯罩把主要光束收在手磨附近，桌角只接到散射光。
  const beam = new SpotLight(desk.color, 4.8, 1.95, 0.98, 0.8)
  beam.position.copy(desk.position)
  beam.target.position.fromArray(plan.anchors.Grinder)
  scene.add(beam, beam.target)
  const wall = point('wall', 4.65, 5.3)
  const entry = point('entry', 4.2, 5.2)

  const fire = point('fire', 0, 7)
  // 只让固定家具投影。炉火亮度可以逐帧变化，遮挡关系只需计算一次。
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  for (const light of [fire, entry, wall]) {
    light.castShadow = true
    const shadow = light.shadow
    shadow.autoUpdate = false
    shadow.needsUpdate = true
    shadow.camera.near = 0.05
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias = 0.008
    shadow.bias = -0.0008
    shadow.radius = 6
    shadow.intensity = light === fire ? 0.64 : 0.48
  }
  return { fire, coals: point('coals', 0, 2.8) }
}

/** 海面波峰映出薄冰，波谷遮住镜像。靠岸时视线更陡，倒影随之变淡。 */
function makeSea(waves: Texture, time: Uniform<number>) {
  waves.anisotropy = 8
  return new ShaderMaterial({
    transparent: true,
    toneMapped: false,
    depthWrite: false,
    uniforms: { waves: { value: waves }, time },
    vertexShader: `
      varying vec3 surface;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        surface = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform sampler2D waves;
      uniform float time;
      varying vec3 surface;
      void main() {
        vec2 uv = surface.xz * vec2(.21, .019);
        float swell = texture2D(waves, uv * .59 - vec2(.009, .002) * time).g - .5;
        float slope = texture2D(waves, uv + vec2(.011, .003) * time + .24 * swell).g - .5;
        float crest = smoothstep(-.025, .035, slope + .65 * swell);
        float offshore = smoothstep(15., 43., length(surface - cameraPosition));
        float reflection = offshore * (.154 + .59 * crest * crest);
        vec3 water = mix(vec3(.001, .004, .016), vec3(.002, .013, .042), crest);
        gl_FragColor = vec4(water, 1. - reflection);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** 窗外远景使用顶点色，水面下的冰山镜像与真实峰面共用网格。 */
function setSurfaces(model: Group, time: Uniform<number>) {
  const embers = new MeshStandardMaterial({
    color: '#140f12',
    metalness: 0.94,
    roughness: 0.96,
    toneMapped: false,
    emissive: '#fa4707',
    emissiveIntensity: 0,
  })
  let contact: MeshBasicMaterial | undefined
  const snow = new MeshBasicMaterial({ vertexColors: true })
  const ice = new MeshBasicMaterial({ vertexColors: true })
  const moon = new Vector3(-0.65, 1, 0.56).normalize()
  const normal = new Vector3()
  const tinted = new Set<number>()
  const fixed = new Set([
    'Stove', 'Chair', 'HearthCarrier', 'SideStump', 'Block', 'SupplyBench', 'CoffeeCounter', 'WoodRack', 'Entrance',
  ])
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const surface = node.material as MeshStandardMaterial
    const parent = node.parent!.name
    node.castShadow = fixed.has(parent) && !surface.transparent
    node.receiveShadow = node.castShadow || parent === 'Cabin' || parent === 'Carpet'
    if (parent.startsWith('FireLog') && surface.name !== 'Ember') {
      // 焦木只保留漫反射，火光落到劈面上时也能看见木纹。
      node.material = new MeshLambertMaterial({ map: surface.map, vertexColors: true, color: '#c79e8b' })
      return
    }
    if (parent === 'Glacier') {
      // 冰壁顶点已包含不同厚度的透光色。浮冰表面按月光方向着色。
      node.material = new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      return
    }
    switch (surface.name) {
      case 'Floorboards':
      case 'Cladding':
      case 'Pine':
        surface.color.set('#c9d9e7')
        surface.map!.anisotropy = 8
        surface.normalMap!.anisotropy = 4
        surface.roughnessMap!.anisotropy = 4
        break
      case 'Wool':
        surface.color.setScalar(1.42)
        break
      case 'EndGrain':
        surface.map!.anisotropy = 4
        break
      case 'Iron':
        surface.color.set('#393841')
        surface.metalness = 0.49
        break
      case 'Cloud':
        surface.emissive.set('#ffb054')
        surface.emissiveIntensity = 10
        break
      case 'Fir':
      case 'Ice': {
        // 远处雪景只受月光影响。按网格计算一次明暗，树的实例共用顶点色。
        const geometry = node.geometry
        if (!tinted.has(geometry.id)) {
          tinted.add(geometry.id)
          const { color, normal: normals } = geometry.attributes
          for (let i = 0; i < color.count; i++) {
            normal.fromBufferAttribute(normals, i)
            const shade = 0.16 + 0.61 * Math.max(0, normal.dot(moon))
            color.setXYZ(i, color.getX(i) * shade * 0.27, color.getY(i) * shade * 0.54, color.getZ(i) * shade)
          }
        }
        node.material = surface.name === 'Fir' ? snow : ice
        break
      }
      case 'Sea':
        node.material = makeSea(surface.normalMap!, time)
        break
      case 'Glass':
        surface.roughness = 0.58
        surface.metalness = 0.04
        surface.depthWrite = false
        break
      case 'Paper':
        surface.depthWrite = false
        break
      case 'JarGlass':
        surface.envMapIntensity = 0.86
        surface.depthWrite = false
        break
      case 'Contact':
        // 阴影贴片只压暗接触处，不能反射火光。
        contact ??= new MeshBasicMaterial({ map: surface.map, transparent: true, depthWrite: false })
        node.material = contact
        break
      case 'Ember':
        node.material = embers
        break
      case 'Sky':
        node.material = new MeshBasicMaterial({ map: surface.emissiveMap, color: surface.emissive })
        break
    }
  })
  const glacier = model.getObjectByName('Glacier')!
  const mirror = glacier.clone()
  mirror.name = 'Reflection'
  mirror.scale.y = -1
  model.add(mirror)
  return embers
}

/** 在固定灯点亮后拍下室内。铜件跟随观察方向反射窗框和暖灯。 */
function reflectRoom(scene: Scene, model: Group, renderer: WebGLRenderer) {
  const probe = new PMREMGenerator(renderer)
  const reflection = probe.fromScene(scene, 0, 0.08, 230, { position: new Vector3(-0.45, 1.57, -0.28) })
  probe.dispose()
  model.traverse((node) => {
    if (!(node instanceof Mesh) || node.material.name !== 'Brass') return
    node.material.envMap = reflection.texture
    node.material.envMapIntensity = 2.35
    node.material.needsUpdate = true
  })
}

/** 让两层火焰都处于门框后方，侧面观察时能看到火苗间的间距。 */
function makeFlames(model: Group, texture: Texture) {
  texture.colorSpace = SRGBColorSpace
  const source = model.getObjectByName('FireSource')!
  const group = new Group()
  group.position.copy(source.position)
  group.rotation.y = model.getObjectByName('Stove')!.rotation.y
  model.add(group)
  return [-0.055, -0.184].map((depth) => {
    const material = new MeshBasicMaterial({
      color: new Color(2.9, 1.22, 0.98), map: texture, toneMapped: false, transparent: true, depthWrite: false,
    })
    const plane = new Mesh(new PlaneGeometry(0.731, 0.654), material)
    plane.position.set(0, 0.306, depth)
    group.add(plane)
    return plane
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
  const [gltf, texture] = await Promise.all([
    new GLTFLoader().loadAsync(`${directory}cabin.glb`),
    new TextureLoader().loadAsync(`${directory}flame.png`),
  ])
  const model = gltf.scene
  for (const name of ['WetGrounds', 'CoffeeGrounds', 'CoffeeInCup']) model.getObjectByName(name)!.visible = false
  scene.add(model)
  const sash = model.getObjectByName('WindowSash')!
  const curtain = model.getObjectByName('Curtain')!
  const { fire, coals } = addLighting(scene, renderer)
  const seaTime = new Uniform(0)
  const embers = setSurfaces(model, seaTime)
  reflectRoom(scene, model, renderer)
  const flames = makeFlames(model, texture)
  const snow = createSnow(scene)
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
  return {
    scene, camera, renderer, model, frame,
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
      seaTime.value = elapsed
      visibleFire = reduce ? fireStrength : MathUtils.damp(visibleFire, fireStrength, 10, delta)
      if (visibleFire < 0.001) visibleFire = 0
      const strength = fireFrame(visibleFire, elapsed)
      fire.intensity = strength.light * 3.95
      coals.intensity = strength.light * 0.064
      embers.emissiveIntensity = strength.ember * 0.94
      for (let i = 0; i < flames.length; i++) {
        const layer = flames[i]
        const wave = elapsed * (9 + 0.94 * i) + i * 1.26
        const height = (0.43 + 0.57 * visibleFire) * (0.98 + 0.084 * Math.sin(wave * 1.33))
        const bend = draft * (0.20 + 0.31 * (1 - visibleFire))
        layer.visible = visibleFire > 0
        layer.rotation.z = -bend + 0.062 * Math.sin(wave)
        layer.scale.y = height
        layer.position.x = bend * 0.23
        // 火苗伸缩时，焰根贴着炉床上的余烬。
        layer.position.y = 0.327 * height - 0.021
        layer.material.opacity = strength.flame * (1 - i * 0.18) * (1 - bend * 0.4)
      }
      sash.rotation.y = reduce ? windowAngle : MathUtils.damp(sash.rotation.y, windowAngle, 9, delta)
      curtain.rotation.x = reduce ? 0 : (0.018 + draft * 0.12) * Math.sin(elapsed * (1.5 + draft))
      snow(elapsed, snowPixels)
      const warmth = MathUtils.clamp((roomC - 12) / 16, 0, 1)
      const targetMist = windowAngle > 0 ? 0.06 : 0.31 + warmth * 0.21
      mist = reduce ? targetMist : MathUtils.damp(mist, targetMist, 1.6, delta)
      fog(mist, warmth)
    },
    render() {
      renderer.render(scene, camera)
    },
  }
}
