import './style.css'
import { createCabin } from './view/cabin.ts'
import { startCabinGame } from './world/game.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#cabin')!
const status = document.querySelector<HTMLParagraphElement>('#status')!

try {
  const view = await createCabin(canvas)
  startCabinGame(canvas, view)
  status.hidden = true
} catch (error) {
  status.textContent = '木屋加载失败。请刷新页面，或检查浏览器是否支持 WebGL 2。'
  console.error(error)
}
