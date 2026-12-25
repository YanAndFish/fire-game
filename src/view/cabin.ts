import {
  AgXToneMapping,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { fireFrame } from './fire-frame.ts'
import sample from './sample.json'

/** 炉边镜头使用一扇可开窗和一台可调火势的壁炉。 */
interface CabinView {
  /** 设置 0 到 1 的火势。 */
  setFire(strength: number): void
  /** 将窄窗扇向屋内打开或合上。 */
  setWindow(open: boolean): void
}

/** 加载炉边模型和贴图，返回可以调光并开关窗户的视图。 */
export async function createCabin(canvas: HTMLCanvasElement): Promise<CabinView> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = AgXToneMapping
  renderer.toneMappingExposure = 1.27
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))

  const scene = new Scene()
  scene.background = new Color('#090f1d')
  const camera = new PerspectiveCamera(sample.camera.fov, 1, 0.05, 130)
  camera.position.fromArray(sample.camera.position)
  camera.lookAt(sample.camera.target[0], sample.camera.target[1], sample.camera.target[2])

  const directory = `${import.meta.env.BASE_URL}cabin/`
  const [gltf, flameTexture] = await Promise.all([
    new GLTFLoader().loadAsync(`${directory}lighting.glb`),
    new TextureLoader().loadAsync(`${directory}flame.png`),
  ])
  scene.add(gltf.scene)

  const sash = gltf.scene.getObjectByName('WindowSash')
  if (!sash) throw new Error('模型中缺少窗扇')

  scene.add(new HemisphereLight('#a8c4fa', '#655c64', 0.48))

  const outside = new DirectionalLight('#a3c5ff', 1.08)
  outside.position.set(-6, 11, 9)
  scene.add(outside)

  const moon = new PointLight(sample.moon.color, sample.moon.power * 0.034, 12)
  moon.position.fromArray(sample.moon.position)
  scene.add(moon)

  const lamp = new PointLight(sample.lamp.color, sample.lamp.power * 0.38, 5)
  lamp.position.fromArray(sample.lamp.position)
  scene.add(lamp)

  const fire = new PointLight(sample.fire.color, 0, 8)
  fire.position.fromArray(sample.fire.light)
  const fireBounce = new PointLight(sample.fire.color, 0, 5)
  fireBounce.position.fromArray(sample.fire.bounce)
  scene.add(fire, fireBounce)

  const embers = new MeshStandardMaterial({
    color: '#331818',
    roughness: 0.9,
    emissive: '#ff5728',
    emissiveIntensity: 0,
  })
  gltf.scene.traverse((object) => {
    if (object instanceof Mesh && object.name.startsWith('FireEmber_')) object.material = embers
  })

  flameTexture.colorSpace = SRGBColorSpace
  const fireShape = new Group()
  fireShape.position.fromArray(sample.fire.position)
  const flameLayers = [0, -0.13, -0.24].map((depth) => {
    const material = new MeshBasicMaterial({
      color: new Color().setScalar(2.5),
      map: flameTexture,
      transparent: true,
      depthWrite: false,
    })
    const plane = new Mesh(new PlaneGeometry(0.82, 0.49), material)
    plane.position.set(0, 0.2, depth)
    fireShape.add(plane)
    return plane
  })
  scene.add(fireShape)

  let fireStrength = 1
  let windowAngle = sash.rotation.y
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    renderer.setSize(width, height, false)
    camera.aspect = width / Math.max(1, height)
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()

  let last = performance.now()
  renderer.setAnimationLoop((now) => {
    const delta = Math.min((now - last) / 1000, 0.1)
    last = now
    const t = reduceMotion.matches ? 0 : now / 1000
    const frame = fireFrame(fireStrength, t)
    fire.intensity = frame.light * sample.fire.power * 0.29
    fireBounce.intensity = frame.light * sample.fire.power * 0.064
    embers.emissiveIntensity = frame.ember * 2.7
    fireShape.visible = frame.flame > 0

    flameLayers.forEach((layer, i) => {
      const wave = t * (9 + 0.94 * i) + i * 1.26
      layer.rotation.z = 0.075 * Math.sin(wave)
      layer.scale.y = 0.91 + 0.095 * Math.sin(wave * 1.33)
      layer.scale.x = i === 0 ? 1 : 0.92
      layer.material.opacity = frame.flame * (1 - i * 0.23)
    })
    sash.rotation.y = reduceMotion.matches ? windowAngle : MathUtils.damp(sash.rotation.y, windowAngle, 9, delta)
    renderer.render(scene, camera)
  })

  return {
    setFire(strength) {
      fireStrength = MathUtils.clamp(strength, 0, 1)
    },
    setWindow(open) {
      windowAngle = open ? -0.31 : 0
    },
  }
}
