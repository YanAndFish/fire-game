import './style.css'
import { createCabin } from './view/cabin.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#cabin')!
const status = document.querySelector<HTMLParagraphElement>('#status')!
const fire = document.querySelector<HTMLButtonElement>('#fire')!
const windowSwitch = document.querySelector<HTMLButtonElement>('#window')!

/** 将按钮的按下状态和文字同时更新，并把选择传给场景。 */
function bindToggle(button: HTMLButtonElement, enabledText: string, disabledText: string, change: (enabled: boolean) => void) {
  const value = button.querySelector<HTMLSpanElement>('.value')!
  button.addEventListener('click', () => {
    const enabled = button.getAttribute('aria-pressed') !== 'true'
    change(enabled)
    button.setAttribute('aria-pressed', String(enabled))
    value.textContent = enabled ? enabledText : disabledText
  })
  button.disabled = false
}

try {
  const view = await createCabin(canvas)
  bindToggle(fire, '燃烧', '熄灭', (enabled) => view.setFire(enabled ? 1 : 0))
  bindToggle(windowSwitch, '打开', '关上', view.setWindow)
  status.hidden = true
} catch (error) {
  status.textContent = '木屋加载失败。请刷新页面，或检查浏览器是否支持 WebGL 2。'
  console.error(error)
}
