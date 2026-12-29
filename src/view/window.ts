import {
  DoubleSide, Frustum, MathUtils, HalfFloatType, Matrix4, Mesh, PerspectiveCamera, ShaderMaterial,
  Vector3, WebGLRenderTarget, type Group, type Scene, type WebGLRenderer,
} from 'three'

/** 从窗外的镜像位置拍摄室内。窗扇转开时改用随窗扇转动的环境反光。 */
export function createWindowReflection(scene: Scene, model: Group, renderer: WebGLRenderer) {
  const fixed = model.getObjectByName('Cabin_WindowGlass') as Mesh
  const moving = model.getObjectByName('WindowSash_WindowGlass') as Mesh
  const sash = moving.parent!
  const sashGlass = moving.material
  const target = new WebGLRenderTarget(512, 288, { type: HalfFloatType })
  const mirror = new PerspectiveCamera()
  mirror.matrixAutoUpdate = false
  mirror.layers.set(1)
  const depth = fixed.geometry.getAttribute('position').getZ(0)
  const reflection = new Matrix4().makeScale(1, 1, -1).setPosition(0, 0, 2 * depth)
  const flip = new Vector3(-1, 1, 1)
  const projected = new Matrix4()
  const frustum = new Frustum()
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    uniforms: { room: { value: target.texture } },
    vertexShader: `
      varying vec4 clip;
      varying vec3 world;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        world = p.xyz;
        clip = projectionMatrix * viewMatrix * p;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      varying vec4 clip;
      varying vec3 world;
      uniform sampler2D room;
      void main() {
        vec2 uv = clip.xy / clip.w * vec2(-.5, .5) + .5;
        float cosine = abs(normalize(cameraPosition - world).z);
        float fresnel = .04 + .96 * pow(1. - cosine, 5.);
        vec3 reflected = texture2D(room, uv).rgb;
        gl_FragColor = vec4(reflected, min(.24, fresnel * 1.84));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })
  fixed.material = material
  fixed.renderOrder = moving.renderOrder = 1
  const previousPose = new Matrix4()
  let nextUpdate = 0
  return (camera: PerspectiveCamera, low: boolean) => {
    camera.updateMatrixWorld()
    projected.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(projected).intersectsObject(fixed)) return
    const now = performance.now()
    moving.material = Math.abs(sash.rotation.y) < .002 ? material : sashGlass
    const width = low ? 256 : 512
    if (projected.equals(previousPose) && now < nextUpdate && target.width === width) return
    previousPose.copy(projected)
    nextUpdate = now + (low ? 400 : 135)
    target.setSize(width, MathUtils.clamp(Math.round(width / camera.aspect), 1, 768))
    // 反射改变坐标系的手性，先把相机水平翻转，再在玻璃上翻回纹理。
    mirror.matrix.multiplyMatrices(reflection, camera.matrixWorld).scale(flip)
    mirror.updateMatrixWorld(true)
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
}
