import {
  AgXToneMapping,
  Box3,
  Color,
  DoubleSide,
  Group,
  HemisphereLight,
  LinearMipmapLinearFilter,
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
  WebGLRenderTarget,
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
  const embers = new MeshStandardMaterial({
    color: '#140f12',
    metalness: 0.94,
    roughness: 0.96,
    toneMapped: false,
    emissive: '#fa4707',
    emissiveIntensity: 0,
  })
  let contact: MeshBasicMaterial | undefined
  const sea = model.getObjectByName('Water_Sea') as Mesh
  const waves = (sea.material as MeshStandardMaterial).normalMap!
  waves.anisotropy = 2
  const snow = makeSnow(waves)
  const ice = makeIce(waves)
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
      case 'Ice':
        node.material = ice
        break
      case 'Fir':
        node.material = snow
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
        node.material = new MeshBasicMaterial({ map: surface.emissiveMap, color: new Color(.76, .76, .88), toneMapped: false })
        break
    }
  })
  sea.material = makeSea(renderer, model, waves, time)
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
  const embers = setSurfaces(model, seaTime, renderer)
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
