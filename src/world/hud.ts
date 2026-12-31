import type { MoveKey } from '../player/controls.ts'
import type { ActionHint, CabinFeedback } from '../simulation/index.ts'

export type CabinScreen = 'entry' | 'playing' | 'paused' | 'help'

/** 缓存界面元素，让温度、按键和动作提示由游戏循环刷新。 */
export function createCabinHud() {
  const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
  const root = get('hud')
  const entry = get('entry')
  const playing = get('playing')
  const tips = get('tips')
  const mutedIcon = get('muted')
  const volume = get('sound-value')
  const music = get<HTMLButtonElement>('music')
  const musicValue = get('music-value')
  const quality = get('quality-value')
  const suggestion = get('suggestion')
  const pausedPanel = get('paused')
  const sound = get<HTMLButtonElement>('sound')
  const help = get<HTMLButtonElement>('help')
  const pause = get<HTMLButtonElement>('pause')
  const resume = get<HTMLButtonElement>('resume')
  const lowQuality = get<HTMLButtonElement>('low-quality')
  const temp = get('temperature')
  const degrees = get('degrees')
  const comfort = get('comfort')
  const reticle = get('reticle')
  const actionPanel = get('action')
  const actionKey = get('action-key')
  const actionText = get('action-text')
  const progress = get<HTMLProgressElement>('action-progress')
  const message = get('message')
  const intro = get('intro')
  const seatActions = get('seat-actions')
  const inspect = get<HTMLButtonElement>('inspect')
  const inspectText = get('inspect-text')
  const drink = get<HTMLButtonElement>('drink')
  const stand = get<HTMLButtonElement>('stand')
  const touch = matchMedia('(pointer: coarse)')
  const options = Array.from(pausedPanel.querySelectorAll('button'))
  // 让高亮跟随焦点。鼠标停在选项上时，方向键也可以改变选择。
  for (const button of options) {
    button.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse' && document.activeElement !== button) button.focus({ preventScroll: true })
    })
  }
  window.addEventListener('keydown', (event) => {
    if (pausedPanel.hidden || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return
    event.preventDefault()
    const index = options.findIndex(button => button === document.activeElement)
    const next = Math.max(0, index) + (event.code === 'ArrowUp' ? -1 : 1)
    options[(next + options.length) % options.length].focus()
  })
  if (!touch.matches) {
    // 锁定鼠标后，快捷操作按钮仅用来标出快捷键。
    inspect.tabIndex = drink.tabIndex = stand.tabIndex = -1
  }
  let introEnds = 0
  let messageEnds = 0

  /** 只在内容变化时修改文字，以免反复触发辅助功能播报。 */
  function setText(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value
  }

  return {
    entry, sound, music, help, pause, resume, lowQuality, drink, stand, inspect,
    /** 界面中的方向按钮与其对应的行走按键。 */
    directions: Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-direction]')).map((button) => ({
      button,
      key: button.dataset.direction as MoveKey,
    })),
    /** 只让当前界面接收操作。返回游戏前移走按钮焦点，让空格可以起身。 */
    setScreen(screen: CabinScreen) {
      root.hidden = false
      entry.hidden = screen !== 'entry'
      playing.hidden = screen !== 'playing'
      pausedPanel.hidden = screen !== 'paused' && screen !== 'help'
      tips.hidden = screen !== 'help'
      help.setAttribute('aria-expanded', String(!tips.hidden))
      if (screen === 'playing') {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
        if (!introEnds) introEnds = performance.now() + 10000
      } else {
        actionPanel.hidden = true
        reticle.style.removeProperty('--held')
        if (!pausedPanel.hidden) (tips.hidden ? resume : help).focus({ preventScroll: true })
      }
    },
    /** 根据当前炉火和手冲进度显示下一步操作。 */
    setSuggestion(text: string) {
      setText(suggestion, text)
    },
    /** 静音时在画面角落显示提示。 */
    setMute(muted: boolean) {
      setText(volume, muted ? '关' : '开')
      mutedIcon.toggleAttribute('hidden', !muted)
      sound.setAttribute('aria-pressed', String(muted))
    },
    /** 配乐单独开关，总静音时也可以调整这项设置。 */
    setMusic(enabled: boolean) {
      setText(musicValue, enabled ? '开' : '关')
      music.setAttribute('aria-pressed', String(enabled))
    },
    /** 标出当前绘制分辨率对应的画质。 */
    setQuality(low: boolean) {
      setText(quality, low ? '流畅' : '标准')
      lowQuality.setAttribute('aria-pressed', String(low))
    },
    /** 显示一次动作结果或暂停前的室温提醒。 */
    notify(text: string) {
      setText(message, text)
      messageEnds = performance.now() + 3500
      message.hidden = false
    },
    /** 玩家劈好第一块柴后收起入口提示。 */
    dismissIntro() {
      intro.hidden = true
    },
    /** 掀开壶盖时显示水量。有水时还会显示当前水温。 */
    setInspection(available: boolean, inspecting: boolean, ml: number, waterC: number) {
      if (inspect.hidden === available) inspect.hidden = !available
      if (!available) return
      const reading = ml > 0 ? `${ml} ml · ${Math.round(waterC)} °C` : '空壶'
      setText(inspectText, inspecting ? `${reading}　盖上壶盖` : '查看壶内')
    },
    /** 入座后隐藏方向按钮。手里有咖啡时才显示饮用按钮。 */
    setSeated(seated: boolean, drinkable: boolean) {
      const hidden = !seated && !drinkable
      if (seatActions.hidden !== hidden) seatActions.hidden = hidden
      if (stand.hidden === seated) stand.hidden = !seated
      if (drink.hidden === drinkable) drink.hidden = !drinkable
      root.classList.toggle('seated', seated)
    },
    /** 更新一行温度和当前目标的操作提示。 */
    update(
      roomC: number,
      feedback: CabinFeedback,
      hint: ActionHint | null,
      centerReady: boolean,
      now: number,
    ) {
      setText(degrees, `${roomC.toFixed(1)} °C`)
      if (temp.dataset.comfort !== feedback.comfort) {
        temp.dataset.comfort = feedback.comfort
        setText(comfort, { cold: '偏冷', hot: '偏热', comfortable: '' }[feedback.comfort])
        comfort.hidden = feedback.comfort === 'comfortable'
      }
      if (!message.hidden && now >= messageEnds) message.hidden = true
      if (!intro.hidden && now >= introEnds) intro.hidden = true
      if (feedback.holdProgress !== null) {
        progress.value = feedback.holdProgress
        reticle.style.setProperty('--held', `${feedback.holdProgress}turn`)
      } else if (!progress.hidden) reticle.style.removeProperty('--held')
      progress.hidden = feedback.holdProgress === null
      if (reticle.dataset.ready !== String(centerReady)) reticle.dataset.ready = String(centerReady)
      actionPanel.hidden = !hint || (!message.hidden && hint.message === message.textContent)
      if (!hint) return
      actionKey.hidden = !hint.enabled || (touch.matches && hint.mode === 'hold')
      if (!actionKey.hidden) setText(actionKey, touch.matches ? '轻触' : '左键 / E')
      setText(actionText, hint.message)
    },
  }
}
