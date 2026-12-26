/** 浏览器视口中的指针坐标。锁定鼠标时使用视口中心。 */
export interface PointerPoint {
  /** 距视口左边缘的像素数。 */
  readonly x: number
  /** 距视口上边缘的像素数。 */
  readonly y: number
}

/** 触屏方向按钮与键盘行走使用相同的方向。 */
export type MoveKey = 'KeyW' | 'KeyA' | 'KeyS' | 'KeyD'

/** 游戏对键鼠、触屏和页面状态改变的响应。 */
interface ControlHandlers {
  /** 当前是否可以行走、转头和操作物品。 */
  readonly isPaused: () => boolean
  /** 应用鼠标或拖动产生的视角变化，参数为像素数。 */
  readonly look: (dx: number, dy: number) => void
  /** 尝试操作准星或指针下的物品。拖动模式下，短按可等到松手才触发。 */
  readonly press: (source: 'keyboard' | 'pointer', point: PointerPoint | null, deferTap?: boolean) => boolean
  /** 松手时取消对应输入的按住操作。 */
  readonly release: (source: 'keyboard' | 'pointer') => void
  /** 由 Esc 或菜单切换暂停。 */
  readonly togglePause: () => void
  /** 锁定鼠标时按 Esc，或者锁定被浏览器解除时进入暂停。 */
  readonly pause: () => void
  /** 标签页显示或隐藏时更新模拟和声音。 */
  readonly visibility: (hidden: boolean) => void
  /** 在用户首次点击、触碰或按键时启用声音。 */
  readonly gesture: () => void
  /** 切换精简的玩法提示。 */
  readonly toggleHelp: () => void
  /** 切换声音的静音状态。 */
  readonly toggleMute: () => void
  /** 尝试执行坐姿快捷动作。返回 false 时保留按键的默认行为。 */
  readonly seatAction: (action: 'drink' | 'stand') => boolean
  /** 鼠标锁定未生效时提示玩家用拖动环顾。 */
  readonly pointerLockFailed: () => void
}

/** 记录同一次点击或拖动，稍微抖动时仍可点击物品。 */
interface PointerGesture {
  /** 这次操作的浏览器指针编号。 */
  readonly id: number
  /** 按下位置，用于判定是否已经开始拖动。 */
  readonly start: PointerPoint
  /** 上次指针所在位置，用于计算拖动改变的角度。 */
  last: PointerPoint
  /** 移动超过点击容差后为 true。 */
  dragging: boolean
  /** 是否已经在按下时触发按住操作。 */
  readonly held: boolean
}

const MOVEMENT = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
])

/** 接入键鼠与触屏。无法锁定鼠标时可拖动环顾并直接点击物品。 */
export function createPlayerControls(canvas: HTMLCanvasElement, handle: ControlHandlers) {
  const abort = new AbortController()
  const { signal } = abort
  const keys = new Set<string>()
  const touch = new Map<number, MoveKey>()
  let pointer: PointerGesture | null = null
  let locked = document.pointerLockElement === canvas
  let hover: PointerPoint | null = null

  /** 清理移动和按住操作，等待下一次真实的按下。 */
  function clear() {
    keys.clear()
    touch.clear()
    pointer = null
    hover = null
    handle.release('keyboard')
    handle.release('pointer')
  }

  window.addEventListener('keydown', (event) => {
    const element = event.target
    if (element instanceof HTMLElement && (element.isContentEditable || element.matches('input, textarea, select'))) return
    const { code } = event
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (MOVEMENT.has(code)) {
      event.preventDefault()
      if (!handle.isPaused() && !event.repeat) {
        handle.gesture()
        keys.add(code)
      }
      return
    }
    if (event.repeat) return
    switch (code) {
      case 'KeyE':
        event.preventDefault()
        handle.gesture()
        if (!handle.isPaused()) handle.press('keyboard', null)
        break
      case 'Escape':
        event.preventDefault()
        if (locked) {
          handle.pause()
          document.exitPointerLock()
        } else {
          handle.togglePause()
        }
        break
      case 'KeyH':
        handle.gesture()
        handle.toggleHelp()
        break
      case 'KeyM':
        handle.gesture()
        handle.toggleMute()
        break
      case 'KeyF':
        if (handle.seatAction('drink')) event.preventDefault()
        break
      case 'Space':
        if (!(element instanceof HTMLButtonElement) && handle.seatAction('stand')) event.preventDefault()
        break
    }
  }, { signal })

  window.addEventListener('keyup', ({ code }) => {
    keys.delete(code)
    if (code === 'KeyE') handle.release('keyboard')
  }, { signal })

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer || handle.isPaused()) return
    const point = { x: event.clientX, y: event.clientY }
    hover = point
    handle.gesture()
    const held = locked ? handle.press('pointer', null) : handle.press('pointer', point, true)
    pointer = { id: event.pointerId, start: point, last: point, dragging: false, held }
    if (!locked) canvas.setPointerCapture(event.pointerId)
  }, { signal })

  canvas.addEventListener('pointermove', (event) => {
    hover = { x: event.clientX, y: event.clientY }
  }, { signal })
  canvas.addEventListener('pointerleave', () => {
    if (!pointer) hover = null
  }, { signal })

  window.addEventListener('pointermove', (event) => {
    if (handle.isPaused()) return
    if (locked) return
    if (!pointer || pointer.id !== event.pointerId) return
    const { clientX: x, clientY: y } = event
    if (!pointer.dragging && Math.hypot(x - pointer.start.x, y - pointer.start.y) >= 5) {
      pointer.dragging = true
      handle.release('pointer')
    }
    if (pointer.dragging) {
      handle.look(x - pointer.last.x, y - pointer.last.y)
      pointer.last = { x, y }
    }
  }, { signal })

  window.addEventListener('mousemove', ({ movementX, movementY }) => {
    if (locked && !handle.isPaused()) handle.look(movementX, movementY)
  }, { signal })

  window.addEventListener('pointerup', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return
    const ended = pointer
    pointer = null
    if (!handle.isPaused() && !locked && !ended.dragging && !ended.held) {
      const point = { x: event.clientX, y: event.clientY }
      handle.press('pointer', point)
    }
    handle.release('pointer')
  }, { signal })

  window.addEventListener('pointercancel', ({ pointerId }) => {
    if (pointer?.id !== pointerId) return
    pointer = null
    handle.release('pointer')
  }, { signal })

  canvas.addEventListener('lostpointercapture', ({ pointerId }) => {
    if (pointer?.id !== pointerId) return
    pointer = null
    handle.release('pointer')
  }, { signal })

  document.addEventListener('pointerlockerror', handle.pointerLockFailed, { signal })
  document.addEventListener('pointerlockchange', () => {
    const wasLocked = locked
    locked = document.pointerLockElement === canvas
    hover = null
    if (wasLocked && !locked) {
      clear()
      handle.pause()
    }
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear()
    handle.visibility(document.hidden)
  }, { signal })
  window.addEventListener('blur', clear, { signal })

  /** 同时计算前后或左右的按键输入。 */
  function axis(positive: MoveKey, negative: MoveKey) {
    let increase = keys.has(positive)
    let decrease = keys.has(negative)
    for (const direction of touch.values()) {
      increase ||= direction === positive
      decrease ||= direction === negative
    }
    return Number(increase) - Number(decrease)
  }

  return {
    /** 左右行走方向，从 -1 到 1。 */
    get sideways() { return axis('KeyD', 'KeyA') },
    /** 前后行走方向，从 -1 到 1。正数朝相机正前方。 */
    get forward() { return axis('KeyW', 'KeyS') },
    /** 键盘左右观察方向，从 -1 到 1。 */
    get lookX() { return Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')) },
    /** 键盘上下观察方向，从 -1 到 1。正数朝下。 */
    get lookY() { return Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')) },
    /** 鼠标锁定时为 true，点击和操作键都使用准星。 */
    get locked() { return locked },
    /** 返回指针当前所在位置。锁定和拖动时用准星瞄准。 */
    get pointerPoint() { return locked || pointer?.dragging ? null : hover },
    clear,
    /** 只有玩家主动选择锁定才向浏览器发出请求。 */
    lockPointer() {
      handle.gesture()
      if (handle.isPaused() || locked) return
      if (!canvas.requestPointerLock) return handle.pointerLockFailed()
      try {
        void canvas.requestPointerLock()?.catch(handle.pointerLockFailed)
      } catch {
        handle.pointerLockFailed()
      }
    },
    /** 给触屏的方向按钮绑定持续行走。 */
    bindDirection(button: HTMLButtonElement, code: MoveKey) {
      button.addEventListener('pointerdown', (event) => {
        if (handle.isPaused()) return
        handle.gesture()
        button.setPointerCapture(event.pointerId)
        touch.set(event.pointerId, code)
      }, { signal })
      button.addEventListener('lostpointercapture', ({ pointerId }) => touch.delete(pointerId), { signal })
    },
    /** 移除监听与按住状态。 */
    dispose() {
      clear()
      abort.abort()
    },
  }
}
