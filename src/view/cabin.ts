import {
  AgXToneMapping,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  MeshStandardMaterial,
  PMREMGenerator,
  Texture,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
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
  setFire(strength: number): void
  /** 设置窗扇的目标开合状态。 */
  setWindow(open: boolean): void
  /** 按游戏经过的秒数推进炉火和窗扇动画。 */
  update(delta: number): void
  /** 用当前相机绘制一帧。 */
  render(): void
}

/** 装好室内固定灯和炉火光源，返回两盏随火势变化的点光。 */
function addLighting(scene: Scene, renderer: WebGLRenderer) {
  scene.add(new HemisphereLight('#9fbcf2', '#705852', 0.24))
  const winter = new DirectionalLight('#8ebdff', 0.14)
  winter.position.set(-5.9, 10, 10)
  scene.add(winter)

  // 粗糙的铁面和黄铜壶需要有大片高光才能看出弧度。
  const room = new RoomEnvironment()
  const environment = new PMREMGenerator(renderer)
  scene.environment = environment.fromScene(room, 0.04).texture
  scene.environmentIntensity = 0.054
  room.dispose()
  environment.dispose()

  function point(name: keyof typeof plan.lights, strength: number, distance: number) {
    const source = plan.lights[name]
    const light = new PointLight(source.color, strength, distance)
    light.position.fromArray(source.position)
    scene.add(light)
    return light
  }
  point('moon', 7.8, 8)
  point('desk', 0.93, 3.4)
  point('wall', 1.16, 4.4)
  point('entry', 0.78, 4.4)
  return { fire: point('fire', 0, 7), coals: point('coals', 0, 2.8) }
}

/** 窗外远景使用顶点色，水面下的冰山镜像与真实峰面共用网格。 */
function setSurfaces(model: Group) {
  const embers = new MeshStandardMaterial({
    color: '#34211e',
    roughness: 0.96,
    emissive: '#f22503',
    emissiveIntensity: 0,
  })
  const snow = new MeshBasicMaterial({ vertexColors: true })
  const ice = new MeshBasicMaterial({ vertexColors: true })
  const moon = new Vector3(-0.65, 1, 0.56).normalize()
  const normal = new Vector3()
  const tinted = new Set<number>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const surface = node.material as MeshStandardMaterial
    switch (surface.name) {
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
        surface.transparent = true
        surface.opacity = 0.868
        surface.envMapIntensity = 0.009
        surface.emissive.set(0x031429)
        surface.roughness = 0.49
        surface.metalness = 0.06
        surface.depthWrite = false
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
        surface.depthWrite = false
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
      color: new Color(2.8, 1.51, 0.76), map: texture, toneMapped: false, transparent: true, depthWrite: false,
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
  renderer.toneMappingExposure = 1.02
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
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
  const { fire, coals } = addLighting(scene, renderer)
  const embers = setSurfaces(model)
  const flames = makeFlames(model, texture)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let view = plan.cameras.entry
  let elapsed = 0
  let fireStrength = 0
  let windowAngle = 0

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas
    if (!width || !height) return
    renderer.setSize(width, height, false)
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
    setFire(strength) {
      fireStrength = MathUtils.clamp(strength, 0, 1)
    },
    setWindow(open) {
      windowAngle = open ? MathUtils.degToRad(65) : 0
    },
    update(delta) {
      if (!reducedMotion.matches) elapsed += delta
      const strength = fireFrame(fireStrength, elapsed)
      fire.intensity = strength.light * 5.3
      coals.intensity = strength.light * 0.25
      embers.emissiveIntensity = strength.ember * 3.4
      flames.forEach((layer, i) => {
        const wave = elapsed * (9 + 0.94 * i) + i * 1.26
        layer.visible = fireStrength > 0
        layer.rotation.z = 0.062 * Math.sin(wave)
        layer.scale.y = 0.981 + 0.076 * Math.sin(wave * 1.33)
        layer.material.opacity = strength.flame * (1 - i * 0.18)
      })
      sash.rotation.y = reducedMotion.matches ? windowAngle : MathUtils.damp(sash.rotation.y, windowAngle, 9, delta)
    },
    render() {
      renderer.render(scene, camera)
    },
  }
}
