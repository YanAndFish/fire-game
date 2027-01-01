import { Raycaster, Vector2 } from 'three'
import { createCabinAudio, hearthGain } from '../effects/audio.ts'
import { createHearthEffects } from '../effects/hearth.ts'
import { createAimPicker } from '../player/aim.ts'
import { createPlayerCamera } from '../player/camera.ts'
import { createPlayerControls, type PointerPoint } from '../player/controls.ts'
import { quickActions } from '../seating/seat.ts'
import { getActionHint, getCabinFeedback, type SimulationEvent, type SimulationState } from '../simulation/index.ts'
import plan from '../view/cabin.json'
import type { CabinView } from '../view/cabin.ts'
import { canHold, type ActionSelection, type ActionTarget } from './actions.ts'
import { readColliders } from './collision.ts'
import { createHearthTargets, hearthSuggestion } from './hearth.ts'
import { createCabinHud, type CabinScreen } from './hud.ts'
import { createCabinSession } from './session.ts'

/** 手冲和入座可使用的场景资源。 */
export interface CabinExtensionContext {
  /** 相机、模型、渲染器和需要的参考机位。 */
  readonly view: CabinView
  /** 与炉火共用的音频管理器。 */
  readonly audio: ReturnType<typeof createCabinAudio>
  /** 将新目标加入这个列表。器具移动时可直接刷新目标的位置。 */
  readonly targets: ActionTarget[]
  /** 在画面下方短暂显示一条操作结果。 */
  readonly notify: (message: string) => void
}

/** 接入手冲与坐姿的动作和动画。省略的方法由炉火流程负责。 */
export interface CabinExtension {
  /** 使用模拟状态和经过的秒数更新器具、视角与持续音。 */
  readonly update?: (state: SimulationState, delta: number, inspectKettle?: boolean) => void
  /** 接水或闷蒸时需要让壶口对准目标。省略时允许随时查看。 */
  readonly kettleBusy?: boolean
  /** 收到动作生效、阻止或模拟完成的事件。 */
  readonly onEvent?: (event: SimulationEvent, state: SimulationState) => void
  /** 返回一条下一步建议。返回空值时使用炉火建议。 */
  readonly suggestion?: (state: SimulationState) => string | null
  /** 返回当前可瞄准的目标。返回 undefined 时使用所有场景目标。 */
  readonly aimTargets?: (state: SimulationState) => readonly ActionTarget[] | undefined
  /** 返回可忽略的家具名称，例如坐下时相机所在的椅子。 */
  readonly aimCollider?: (state: SimulationState) => string | undefined
}

/** 把玩家输入交给模拟，并用同一份状态更新木屋、界面和声音。 */
export function startCabinGame(
  canvas: HTMLCanvasElement,
  view: CabinView,
  createExtension?: (context: CabinExtensionContext) => CabinExtension,
) {
  const hud = createCabinHud()
  const audio = createCabinAudio(`${import.meta.env.BASE_URL}audio/`)
  const colliders = readColliders(plan.colliders)
  const player = createPlayerCamera(view.camera, colliders)
  view.model.updateMatrixWorld(true)
  const hearth = createHearthTargets(view)
  const effects = createHearthEffects(view)
  const extension = createExtension?.({ view, audio, targets: hearth.targets, notify: hud.notify })
  const fireSource = view.model.getObjectByName('FireSource')!.getWorldPosition(view.camera.position.clone())
  const windowSource = hearth.targets[0].position
  const raycaster = new Raycaster()
  const coordinates = new Vector2()
  const visible: ActionTarget[] = []
  const pick = createAimPicker(colliders)
  let pendingTap: ActionSelection | null = null
  let screen: CabinScreen = 'entry'
  let inspecting = false
  let helpFromGame = false
  let last = performance.now()
  const session = createCabinSession((event) => {
    if (event.type === 'action') {
      if (event.action === 'chop') hud.dismissIntro()
      audio.playAction(event.action)
      effects.onEvent(event)
      if (event.action === 'ignite') hud.notify('炉火点着了')
    } else if (event.type === 'blocked' || event.type === 'fire-out') {
      hud.notify(event.message)
    }
    extension?.onEvent?.(event, session.state)
  })

  /** 用准星或指针坐标选出当前玩家可以碰到的目标。 */
  function aim(point: PointerPoint | null) {
    const state = session.state
    visible.length = 0
    const targets = extension?.aimTargets?.(state) ?? hearth.targets
    for (const target of targets) if (target.visible?.(state) ?? true) visible.push(target)
    if (point) {
      const bounds = canvas.getBoundingClientRect()
      coordinates.set((point.x - bounds.left) / bounds.width * 2 - 1, 1 - (point.y - bounds.top) / bounds.height * 2)
    } else {
      coordinates.set(0, 0)
    }
    view.camera.updateMatrixWorld()
    raycaster.setFromCamera(coordinates, view.camera)
    return pick(raycaster.ray, visible, extension?.aimCollider?.(state))
  }

  /** 从已瞄准的场景位置取得当前模拟动作。 */
  function select(target: ActionTarget | null): ActionSelection | null {
    const action = target?.action(session.state)
    if (extension?.kettleBusy && (action === 'fill-kettle' || action === 'empty-kettle')) return null
    return target && action ? { target: target.id, action } : null
  }

  /** 短按在松手前必须始终对着同一个可用动作。 */
  function isPendingTap(selection: ActionSelection | null) {
    return selection !== null && pendingTap?.target === selection.target && pendingTap.action === selection.action
  }

  /** 进入菜单时冻结模拟和声音，再交还鼠标。 */
  function show(next: CabinScreen) {
    screen = next
    const paused = next !== 'playing'
    session.setPaused(paused)
    audio.setPaused(paused)
    if (paused) {
      inspecting = false
      drinkingFinger = null
      controls.clear()
      controls.releasePointer()
    }
    if (next === 'help') {
      hud.setSuggestion(extension?.suggestion?.(session.state) ?? hearthSuggestion(session.state))
    }
    hud.setScreen(next)
    last = performance.now()
  }

  /** 锁定请求必须在玩家点击或按键的回调里发出。 */
  function play(event?: MouseEvent) {
    if (document.hidden) return
    show('playing')
    audio.unlock()
    const kind = event && 'pointerType' in event ? event.pointerType : ''
    if (kind ? kind === 'mouse' : !matchMedia('(pointer: coarse)').matches) controls.lockPointer()
  }

  /** 失焦时保留已打开的指南或入口。 */
  function pause() {
    if (screen === 'playing') show('paused')
  }

  /** 从暂停菜单打开指南时，收起指南会回到菜单。 */
  function toggleHelp(event?: MouseEvent) {
    if (screen !== 'help') {
      helpFromGame = screen === 'playing'
      show('help')
    } else if (helpFromGame) play(event)
    else show('paused')
  }

  /** 快捷键和屏幕按钮使用相同的动作规则。 */
  function quickAction(action: keyof typeof quickActions, input: 'keyF' | 'button') {
    if (session.state.holding || inspecting || !getActionHint(session.state, action).enabled) return false
    audio.unlock()
    session.press(quickActions[action], input)
    return true
  }

  /** 只有手中的水壶空闲时才可以查看。 */
  function canInspect() {
    const state = session.state
    return state.kettle.location === 'hand' && !state.holding && !extension?.kettleBusy
  }

  /** 按键和触屏按钮共用同一个开盖动作。 */
  function inspectKettle() {
    if (!session.state.paused && canInspect()) inspecting = !inspecting
  }

  const controls = createPlayerControls(canvas, hud.joystick, {
    isPaused: () => session.state.paused,
    look: player.look,
    press(input, point, deferTap) {
      if (inspecting) {
        inspecting = false
        return false
      }
      const selection = select(aim(point))
      if (deferTap && !canHold(session.state, selection)) {
        pendingTap = selection
        return false
      }
      if (!selection || (!deferTap && point && !isPendingTap(selection))) return false
      session.press(selection, input)
      return true
    },
    release(input) {
      if (input === 'pointer') pendingTap = null
      session.release(input)
    },
    start() {
      if (screen !== 'entry') return false
      play()
      return true
    },
    togglePause() {
      if (screen === 'paused') play()
      else show('paused')
    },
    pause,
    gesture: audio.unlock,
    toggleHelp,
    toggleMute: () => hud.setMute(audio.toggleMute()),
    quickAction,
    stopDrinking: () => session.release('keyF'),
    inspectKettle,
    pointerLockFailed: () => hud.notify('鼠标受窗口边缘限制，也可用方向键环顾'),
  })
  hud.entry.addEventListener('click', play)
  hud.help.addEventListener('click', toggleHelp)
  hud.sound.addEventListener('click', () => {
    audio.unlock()
    hud.setMute(audio.toggleMute())
  })
  hud.bindMixer(audio.setLevel)
  hud.pause.addEventListener('click', pause)
  hud.resume.addEventListener('click', play)
  hud.lowQuality.addEventListener('click', () => {
    const enabled = hud.lowQuality.getAttribute('aria-pressed') === 'false'
    view.setLowQuality(enabled)
    hud.setQuality(enabled)
  })
  hud.inspect.addEventListener('click', inspectKettle)
  let drinkingFinger: number | null = null
  hud.drink.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drinkingFinger !== null || !quickAction('drink', 'button')) return
    drinkingFinger = event.pointerId
    hud.drink.setPointerCapture(event.pointerId)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    hud.drink.addEventListener(type, event => {
      if (event.pointerId !== drinkingFinger) return
      drinkingFinger = null
      session.release('button')
    })
  }
  hud.stand.addEventListener('click', () => quickAction('stand', 'button'))

  hearth.update()
  extension?.update?.(session.state, 0)
  effects.update(session.state, getCabinFeedback(session.state), 0)
  show('entry')
  view.renderer.setAnimationLoop((now) => {
    const delta = Math.min(0.1, Math.max(0, (now - last) / 1000))
    last = now
    if (screen === 'entry') view.update(delta)
    if (!session.state.paused) {
      player.inspect(inspecting, delta)
      player.look(controls.lookX * delta * 490, controls.lookY * delta * 380)
      if (!session.state.seat) audio.step(player.move(controls.sideways, controls.forward, delta))
      const center = inspecting ? null : aim(null)
      const centerSelection = select(center)
      const point = inspecting ? null : controls.pointerPoint
      const pointer = point ? aim(point) : center
      const pointerSelection = select(pointer)
      if (pendingTap && !isPendingTap(pointerSelection)) pendingTap = null
      const pointIsActive = point !== null && (session.holdingInput === 'pointer' || (!session.holdingInput && !center))
      session.advance(delta, pointIsActive ? pointerSelection : centerSelection)

      const state = session.state
      const feedback = getCabinFeedback(state)
      const target = pointIsActive ? pointer : center
      const selection = select(target)
      let hint = selection ? getActionHint(state, selection.action) : null
      if (!hint && target?.id === 'StoveInteraction' && state.stove.phase === 'lit') {
        const message = feedback.comfort === 'hot' && !state.window.open
          ? '屋里偏热。可开窗降温。'
          : `炉里有 ${state.stove.logs} 块柴`
        hint = { enabled: false, mode: 'press', message }
      }
      if (state.holding?.action === 'drink') {
        hint = { enabled: false, mode: 'hold', message: `正在喝咖啡 · 剩余 ${Math.ceil(state.brew.pouredMl)} ml` }
      }
      if (state.seat) controls.resetStick()
      hud.update(state.roomC, feedback, hint, !!centerSelection, performance.now())
      hud.setSeated(!!state.seat, state.brew.cup === 'hand' && state.brew.pouredMl > 0)

      const fireStrength = effects.update(state, feedback, delta)
      view.setFire(fireStrength, feedback.draftStrength)
      view.setWindow(state.window.open)
      view.setTemperature(state.roomC)
      view.update(delta)
      hearth.update()
      if (!canInspect()) inspecting = false
      extension?.update?.(state, delta, inspecting)
      hud.setInspection(canInspect(), inspecting, state.kettle.waterMl, state.kettle.waterC)

      const fireDistance = view.camera.position.distanceTo(fireSource)
      const windowDistance = view.camera.position.distanceTo(windowSource)
      const cold = feedback.comfort === 'cold' ? 0.022 : 0
      audio.setLoop('wind', .06 + cold + .26 * feedback.draftStrength / (1 + windowDistance * .18))
      audio.setLoop('hearth', hearthGain(fireStrength, fireDistance))
      audio.setLoop('night', .31)
    }
    view.render()
  })
}
