/** 手指或触控笔在浏览器视口中的坐标。 */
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
  /** 游戏暂停时禁止移动和操作物品。 */
  readonly isPaused: () => boolean
  /** 按鼠标或手指的位移转头，单位为像素。 */
  readonly look: (dx: number, dy: number) => void
  /** 尝试操作准星或指针下的物品。拖动模式下，短按可等到松手才触发。 */
  readonly press: (source: 'keyboard' | 'pointer', point: PointerPoint | null, deferTap?: boolean) => boolean
  /** 松手时取消对应输入的按住操作。 */
  readonly release: (source: 'keyboard' | 'pointer') => void
  /** 入口处用键盘开始游戏。返回 true 表示已进入木屋。 */
  readonly start: () => boolean
  /** 由 Esc 或菜单切换暂停。 */
  readonly togglePause: () => void
  /** 离开窗口或失去鼠标锁定时进入暂停菜单。 */
  readonly pause: () => void
  /** 在用户首次点击、触碰或按键时启用声音。 */
  readonly gesture: () => void
  /** 打开或收起操作指南。 */
  readonly toggleHelp: () => void
  /** 切换声音的静音状态。 */
  readonly toggleMute: () => void
  /** 掀开或盖上手中水壶的盖子。 */
  readonly inspectKettle: () => void
  /** 尝试喝咖啡或起身。返回 false 时保留按键的默认行为。 */
  readonly quickAction: (action: 'drink' | 'stand') => boolean
  /** 提示玩家鼠标只能在窗口内移动。 */
  readonly pointerLockFailed: () => void
}

/** 记录触屏手势。小幅抖动按点击处理。 */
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

/** 用鼠标位移控制朝向。触屏用拖动转头，用轻触选中物品。 */
export function createPlayerControls(canvas: HTMLCanvasElement, handle: ControlHandlers) {
  const abort = new AbortController()
  const { signal } = abort
  const keys = new Set<string>()
  const touch = new Map<number, MoveKey>()
  let pointer: PointerGesture | null = null
  let locked = document.pointerLockElement === canvas
  let mouseDown = false
  let requesting = false
  let warned = false

  /** 暂停时清空按住的键和触屏手势。 */
  function clear() {
    keys.clear()
    touch.clear()
    pointer = null
    mouseDown = false
    handle.release('keyboard')
    handle.release('pointer')
  }

  window.addEventListener('keydown', (event) => {
    const element = event.target
    if (element instanceof HTMLElement && (element.isContentEditable || element.matches('input, textarea, select'))) return
    const { code } = event
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (handle.isPaused() && !event.repeat && (code === 'Enter' || code === 'Space' || MOVEMENT.has(code))) {
      if (handle.start()) event.preventDefault()
    }
    if (MOVEMENT.has(code)) {
      if (handle.isPaused()) return
      event.preventDefault()
      if (!event.repeat) {
        handle.gesture()
        keys.add(code)
      }
      return
    }
    if (event.repeat) return
    switch (code) {
      case 'KeyE':
        if (handle.isPaused()) return
        event.preventDefault()
        handle.gesture()
        handle.press('keyboard', null)
        break
      case 'Escape':
        event.preventDefault()
        handle.togglePause()
        break
      case 'KeyH':
        handle.gesture()
        handle.toggleHelp()
        break
      case 'KeyM':
        handle.gesture()
        handle.toggleMute()
        break
      case 'KeyR':
        if (!handle.isPaused()) handle.inspectKettle()
        break
      case 'KeyF':
        if (handle.quickAction('drink')) event.preventDefault()
        break
      case 'Space':
        if (!(element instanceof HTMLButtonElement) && handle.quickAction('stand')) event.preventDefault()
        break
    }
  }, { signal })

  window.addEventListener('keyup', ({ code }) => {
    keys.delete(code)
    if (code === 'KeyE') handle.release('keyboard')
  }, { signal })

  /** 锁定失败时提示一次，以免后续点击遮住物品的操作反馈。 */
  function lockFailed() {
    if (requesting && !warned && !handle.isPaused()) {
      warned = true
      handle.pointerLockFailed()
    }
    requesting = false
  }

  /** 只在玩家进入木屋或点击画面时请求锁定。 */
  function lockPointer() {
    if (handle.isPaused() || document.pointerLockElement === canvas || requesting) return
    requesting = true
    try {
      void canvas.requestPointerLock()?.catch(lockFailed)
    } catch {
      lockFailed()
    }
  }

  canvas.addEventListener('contextmenu', (event) => {
    if (!handle.isPaused()) event.preventDefault()
  }, { signal })

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer || mouseDown || handle.isPaused()) return
    handle.gesture()
    if (event.pointerType === 'mouse') {
      lockPointer()
      mouseDown = true
      if (!document.pointerLockElement) canvas.setPointerCapture(event.pointerId)
      handle.press('pointer', null)
      return
    }
    const point = { x: event.clientX, y: event.clientY }
    const held = handle.press('pointer', point, true)
    pointer = { id: event.pointerId, start: point, last: point, dragging: false, held }
    canvas.setPointerCapture(event.pointerId)
  }, { signal })

  canvas.addEventListener('pointermove', (event) => {
    if (handle.isPaused() || document.pointerLockElement === canvas) return
    // 浏览器拒绝锁定时，窗口内的鼠标移动也能转头。用指针类型排除触屏模拟的鼠标事件。
    if (event.pointerType === 'mouse') {
      handle.look(event.movementX, event.movementY)
      return
    }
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
    if (document.pointerLockElement === canvas && !handle.isPaused()) handle.look(movementX, movementY)
  }, { signal })

  // 同时按下多个鼠标键时，浏览器只为最后松开的键发送 pointerup。
  window.addEventListener('mouseup', (event) => {
    if (mouseDown && event.button === 0) {
      mouseDown = false
      handle.release('pointer')
    }
  }, { signal })

  window.addEventListener('pointerup', (event) => {
    if (!pointer || pointer.id !== event.pointerId) return
    const ended = pointer
    pointer = null
    if (!handle.isPaused() && !ended.dragging && !ended.held) {
      const point = { x: event.clientX, y: event.clientY }
      handle.press('pointer', point)
    }
    handle.release('pointer')
  }, { signal })

  /** 触屏取消和捕获丢失都会结束本次手势。 */
  function cancelTouch({ pointerId }: PointerEvent) {
    if (pointer?.id !== pointerId) return
    pointer = null
    handle.release('pointer')
  }

  window.addEventListener('pointercancel', (event) => {
    if (event.pointerType === 'mouse') {
      mouseDown = false
      handle.release('pointer')
    } else cancelTouch(event)
  }, { signal })
  canvas.addEventListener('lostpointercapture', cancelTouch, { signal })

  document.addEventListener('pointerlockerror', lockFailed, { signal })
  document.addEventListener('pointerlockchange', () => {
    const wasLocked = locked
    locked = document.pointerLockElement === canvas
    requesting = false
    if (locked) warned = false
    // 请求完成时玩家可能已打开菜单。浏览器用 Esc 解锁时则需要主动暂停。
    if (locked && handle.isPaused()) document.exitPointerLock()
    if (wasLocked && !locked && !handle.isPaused()) handle.pause()
  }, { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) handle.pause()
  }, { signal })
  window.addEventListener('blur', handle.pause, { signal })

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
    /** 触屏按住物品时返回按下位置。鼠标和拖动手势都用准星。 */
    get pointerPoint() { return pointer && !pointer.dragging ? pointer.start : null },
    clear,
    lockPointer,
    /** 打开菜单时主动释放鼠标，避免浏览器的异步通知覆盖下一次进入游戏。 */
    releasePointer() {
      // 快速开关指南时，上一轮锁定的通知可能还在排队。
      requesting = false
      locked = false
      if (document.pointerLockElement === canvas) document.exitPointerLock()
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
