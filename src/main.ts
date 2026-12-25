import './style.css'
import { createCabin, type CameraName } from './view/cabin.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#cabin')!
const status = document.querySelector<HTMLParagraphElement>('#status')!

try {
  const view = await createCabin(canvas)
  const cameras: CameraName[] = ['entry', 'hearth', 'counter', 'seat']
  let fire = true
  let windowOpen = false
  view.setFire(1)
  view.camera.rotation.order = 'YXZ'
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return
    const name = cameras[Number(event.key) - 1]
    if (name) view.frame(name)
    if (event.code === 'KeyF') {
      fire = !fire
      view.setFire(fire ? 1 : 0)
    }
    if (event.code === 'KeyO') {
      windowOpen = !windowOpen
      view.setWindow(windowOpen)
    }
  })
  canvas.addEventListener('pointermove', (event) => {
    if (event.buttons !== 1) return
    view.camera.rotation.y -= event.movementX * 0.003
    view.camera.rotation.x = Math.max(-1.46, Math.min(1.46, view.camera.rotation.x - event.movementY * 0.003))
  })
  let last = performance.now()
  view.renderer.setAnimationLoop((now) => {
    view.update(Math.min(0.1, (now - last) / 1000))
    last = now
    view.render()
  })
  status.hidden = true
} catch (error) {
  status.textContent = '木屋加载失败。请刷新页面，或检查浏览器是否支持 WebGL 2。'
  console.error(error)
}
