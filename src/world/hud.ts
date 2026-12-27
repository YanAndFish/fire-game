import type { MoveKey } from '../player/controls.ts'
import type { ActionHint, CabinFeedback } from '../simulation/index.ts'

/** 缓存界面元素，让温度、按键和动作提示由游戏循环刷新。 */
export function createCabinHud() {
  const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
  const root = get('hud')
  const tips = get('tips')
  const suggestion = get('suggestion')
  const pausedPanel = get('paused')
  const sound = get<HTMLButtonElement>('sound')
  const help = get<HTMLButtonElement>('help')
  const pause = get<HTMLButtonElement>('pause')
  const resume = get<HTMLButtonElement>('resume')
  const lock = get<HTMLButtonElement>('lock')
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
  const drink = get<HTMLButtonElement>('drink')
  const stand = get<HTMLButtonElement>('stand')
  const touch = matchMedia('(pointer: coarse)')
  let helpOpen = false
  let messageEnds = 0

  /** 只在内容变化时修改文字，以免反复触发辅助功能播报。 */
  function setText(element: HTMLElement, value: string) {
    if (element.textContent !== value) element.textContent = value
  }

  return {
    sound, help, pause, resume, lock, lowQuality, drink, stand,
    /** 界面中的方向按钮与其对应的行走按键。 */
    directions: Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-direction]')).map((button) => ({
      button,
      key: button.dataset.direction as MoveKey,
    })),
    /** 帮助打开时为 true，可刷新下一步建议。 */
    get helpOpen() { return helpOpen },
    /** 模型加载后显示温度与操作提示。 */
    show() {
      root.hidden = false
    },
    /** 切换帮助面板。收起时把焦点从帮助按钮和面板移回游戏。 */
    toggleHelp() {
      helpOpen = !helpOpen
      const focused = document.activeElement
      if (!helpOpen && focused instanceof HTMLElement && (focused === help || tips.contains(focused))) {
        focused.blur()
      }
      tips.hidden = !helpOpen
      help.setAttribute('aria-expanded', String(helpOpen))
    },
    /** 显示当前步骤的提示和可用的观察方式。 */
    setSuggestion(text: string, locked: boolean) {
      setText(suggestion, text)
      lock.hidden = locked
    },
    /** 暂停时盖住操作提示并显示回到木屋的按钮。 */
    setPaused(paused: boolean) {
      pausedPanel.hidden = !paused
      reticle.hidden = paused
      if (paused) {
        actionPanel.hidden = true
        resume.focus({ preventScroll: true })
      } else if (document.activeElement === resume) {
        resume.blur()
      }
    },
    /** 更新静音按钮的文字和按下状态。 */
    setMute(muted: boolean) {
      setText(sound, muted ? '声音关' : '声音开')
      sound.setAttribute('aria-pressed', String(muted))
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
    /** 入座后隐藏方向按钮。手里有咖啡时才显示饮用按钮。 */
    setSeated(seated: boolean, drinkable: boolean) {
      const hideControls = !seated
      if (seatActions.hidden !== hideControls) {
        seatActions.hidden = hideControls
        root.classList.toggle('seated', seated)
      }
      const hideDrink = !drinkable
      if (drink.hidden !== hideDrink) drink.hidden = hideDrink
    },
    /** 更新一行温度和当前目标的操作提示。 */
    update(
      roomC: number,
      feedback: CabinFeedback,
      hint: ActionHint | null,
      keyboard: boolean,
      locked: boolean,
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
      if (reticle.dataset.ready !== String(centerReady)) reticle.dataset.ready = String(centerReady)
      actionPanel.hidden = !hint || (!message.hidden && hint.message === message.textContent)
      if (!hint) return
      const key = locked ? 'E / 左键' : keyboard ? 'E' : touch.matches ? '轻触' : '左键'
      actionKey.hidden = !hint.enabled
      if (hint.enabled) setText(actionKey, key)
      setText(actionText, hint.message)
      progress.hidden = feedback.holdProgress === null
      if (feedback.holdProgress !== null) progress.value = feedback.holdProgress
    },
  }
}
