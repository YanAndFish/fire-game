/** 一个模拟步的时长，单位为秒。 */
export const STEP_SECONDS = 0.05
export const CHOP_TICKS = 30
/** 举杯到嘴边需要的步数。到嘴边后每秒喝 40 毫升。 */
export const LIFT_TICKS = 8
export const DRINK_ML_PER_TICK = 40 * STEP_SECONDS
export const GRIND_TICKS = 120
export const LOG_BURN_TICKS = 5400
export const STRONG_DRAFT_TICKS = 900
export const BLOWOUT_TICKS = 1040
export const BREW_ML = 250
export const BLOOM_ML = 40
export const BLOOM_TICKS = 240
export const MIN_POUR_C = 85

/** 需要持续按住才会推进的动作。 */
export type HoldAction = 'chop' | 'grind' | 'pour' | 'drink'

/** 供场景锚点使用的动作名称。 */
export type CabinAction = HoldAction | 'take-wood' | 'return-wood' | 'add-wood'
  | 'take-tinder' | 'take-matches' | 'add-tinder' | 'ignite' | 'toggle-window'
  | 'fill-kettle' | 'empty-kettle' | 'set-kettle-on-stove' | 'take-kettle-from-stove'
  | 'set-kettle-down' | 'take-kettle-from-rest' | 'take-beans' | 'add-filter'
  | 'add-grounds' | 'bloom' | 'take-cup' | 'set-cup-down' | 'take-cup-from-table' | 'return-cup'
  | 'sit' | 'sit-bench' | 'stand'

/** 炉膛中的引火状态和剩余燃料。 */
export interface StoveState {
  /** 熄灭、已放入引火物或正在燃烧。 */
  readonly phase: 'out' | 'primed' | 'lit'
  /** 炉内柴块数量，包含正在燃烧的一块。 */
  readonly logs: number
  /** 当前柴块已燃烧的步数，吹熄时保留。 */
  readonly burnTicks: number
}

/** 窗扇和本次开窗以来的通风时间。 */
export interface WindowState {
  /** 窗扇是否打开。 */
  readonly open: boolean
  /** 持续开窗的步数，关窗时为 0。 */
  readonly openTicks: number
}

/** 水壶的位置和剩余水量。 */
export interface KettleState {
  /** 水壶在水槽、炉顶、手冲台或玩家手上。 */
  readonly location: 'sink' | 'stove' | 'rest' | 'hand'
  /** 剩余水量，单位为毫升。 */
  readonly waterMl: number
  /** 壶内水温，单位为摄氏度。空壶时等于室温。 */
  readonly waterC: number
  /** 当前这壶水是否曾达到沸点。 */
  readonly hasBoiled: boolean
}

/** 一杯咖啡的备料、冲泡和饮用进度。 */
export interface BrewState {
  /** 咖啡豆所在的步骤，从取豆到咖啡粉倒入滤杯。 */
  readonly dose: 'none' | 'beans' | 'ground' | 'in-filter'
  /** 滤杯是否装有滤纸。 */
  readonly hasFilter: boolean
  /** 这份咖啡豆累计研磨的步数。 */
  readonly grindTicks: number
  /** 冲泡时记录累计注水量。端起后表示杯中剩余咖啡，单位为毫升。 */
  readonly pouredMl: number
  /** 闷蒸还需等待的步数，未开始或已完成时为 0。 */
  readonly bloomTicksLeft: number
  /** empty 和 dripper 分别表示手冲台上待冲和冲好的杯子。拿走后用 pouredMl 判断是否喝完。 */
  readonly cup: 'empty' | 'dripper' | 'hand' | 'side-table'
}

/** 玩家当前按住的动作。 */
export interface HeldAction {
  /** 每一步推进的动作。 */
  readonly action: HoldAction
  /** 本次按住已执行的步数，松手时清零。 */
  readonly ticks: number
}

/** 渲染、音效和交互共用的状态。 */
export interface SimulationState {
  /** 生效的模拟步数，可用于驱动可暂停的动画。 */
  readonly ticks: number
  /** 暂停时冻结模拟时间。 */
  readonly paused: boolean
  /** 劈好后待取的柴或玩家手中的柴。 */
  readonly wood: 'none' | 'split' | 'carried'
  /** 口袋里是否有一卷可反复取用的桦皮。 */
  readonly hasTinder: boolean
  /** 口袋里是否有一盒可反复使用的火柴。 */
  readonly hasMatches: boolean
  /** 炉膛中的火和木柴。 */
  readonly stove: StoveState
  /** 窗扇和通风时间。 */
  readonly window: WindowState
  /** 室温，单位为摄氏度。 */
  readonly roomC: number
  /** 水壶的位置、水量和水温。 */
  readonly kettle: KettleState
  /** 备料、冲泡和杯子的位置。 */
  readonly brew: BrewState
  /** 玩家坐在哪张椅子上。站立时为 null。 */
  readonly seat: 'chair' | 'bench' | null
  /** 当前按住的动作，空闲时为 null。 */
  readonly holding: HeldAction | null
}

/** 场景发送的操作。场景负责检测可操作距离和输入何时中断。 */
export type SimulationCommand =
  | {
    /** 开始一次短按或按住操作。 */
    readonly type: 'interact'
    /** 这次按下所对应的动作。 */
    readonly action: CabinAction
  }
  | {
    /** 松手、移开瞄准点或离开可操作距离时取消按住。 */
    readonly type: 'cancel'
  }
  | {
    /** 设置暂停状态并取消按住。 */
    readonly type: 'set-paused'
    /** 暂停时为 true，回到游戏时为 false。 */
    readonly paused: boolean
  }

/** 供界面提示和动作音效使用的结果。 */
export type SimulationEvent =
  | {
    /** 一次短按或完整的按住操作已生效。 */
    readonly type: 'action'
    /** 生效的动作。 */
    readonly action: CabinAction
  }
  | {
    /** 动作被拒绝，或已开始的动作不能再推进。 */
    readonly type: 'blocked'
    /** 未能执行的动作。 */
    readonly action: CabinAction
    /** 向玩家说明如何继续。 */
    readonly message: string
  }
  | {
    /** 炉火刚刚熄灭。 */
    readonly type: 'fire-out'
    /** 熄灭原因，用于选择提示或音效。 */
    readonly reason: 'wind' | 'fuel'
    /** 向玩家说明如何再次点火。 */
    readonly message: string
  }
  | {
    /** 水温从沸点以下升到沸点。 */
    readonly type: 'boiled'
  }

/** 一次命令或一步更新的输出。 */
export interface SimulationResult {
  /** 操作完成后供后续调用读取的模拟状态。 */
  readonly state: SimulationState
  /** 本次调用产生的事件，空数组表示没有事件。 */
  readonly events: readonly SimulationEvent[]
}

/** 当前瞄准的动作及其提示。 */
export interface ActionHint {
  /** 当前是否满足动作条件。 */
  readonly enabled: boolean
  /** 该动作是短按执行，还是需要按住。 */
  readonly mode: 'press' | 'hold'
  /** 动作名称，或者当前无法执行的原因。 */
  readonly message: string
}

/** 可直接绑定场景或声音的数值。 */
export interface CabinFeedback {
  /** 火势从 0 到 1，熄灭时为 0。 */
  readonly fireStrength: number
  /** 通风强度从 0 到 1，关窗时为 0。 */
  readonly draftStrength: number
  /** 当前室温对应的体感提示。 */
  readonly comfort: 'cold' | 'comfortable' | 'hot'
  /** 壶在火上且接近沸点时为 true。 */
  readonly kettleBoiling: boolean
  /** 正按住的动作完成比例，空闲时为 null。 */
  readonly holdProgress: number | null
}

/** 可拿在手上、会影响其他动作的物品。 */
export type CarriedItem = 'wood' | 'kettle' | 'cup'

/** 返回空滤杯和一份尚未取料的咖啡进度。 */
export function emptyBrew(): BrewState {
  return {
    dose: 'none',
    hasFilter: false,
    grindTicks: 0,
    pouredMl: 0,
    bloomTicksLeft: 0,
    cup: 'empty',
  }
}

/** 创建刚进屋时的状态，室温为 12°C。 */
export function createSimulation(): SimulationState {
  return {
    ticks: 0,
    paused: false,
    wood: 'none',
    hasTinder: false,
    hasMatches: false,
    stove: { phase: 'out', logs: 0, burnTicks: 0 },
    window: { open: false, openTicks: 0 },
    roomC: 12,
    kettle: { location: 'sink', waterMl: 0, waterC: 12, hasBoiled: false },
    brew: emptyBrew(),
    seat: null,
    holding: null,
  }
}

/** 返回玩家手上的物品，空手时返回 null。 */
export function getCarriedItem(state: SimulationState): CarriedItem | null {
  if (state.wood === 'carried') return 'wood'
  if (state.kettle.location === 'hand') return 'kettle'
  if (state.brew.cup === 'hand') return 'cup'
  return null
}

/** 读取供当前画面的火焰、水壶和动作进度使用的数值。 */
export function getCabinFeedback(state: SimulationState): CabinFeedback {
  const { stove, roomC, window, kettle, holding, brew } = state
  const fireStrength = stove.phase === 'lit'
    ? (0.52 + 0.24 * (stove.logs - 1)) * (1 - 0.32 * stove.burnTicks / LOG_BURN_TICKS)
    : 0
  let holdProgress = null
  switch (holding?.action) {
    case 'chop':
      holdProgress = holding.ticks / CHOP_TICKS
      break
    case 'grind':
      holdProgress = brew.grindTicks / GRIND_TICKS
      break
    case 'drink':
      holdProgress = 1 - brew.pouredMl / BREW_ML
      break
    case 'pour':
      holdProgress = (brew.pouredMl - BLOOM_ML) / (BREW_ML - BLOOM_ML)
      break
  }
  return {
    fireStrength,
    draftStrength: window.open ? Math.min(1, 0.12 + 0.88 * window.openTicks / STRONG_DRAFT_TICKS) : 0,
    comfort: roomC < 15 ? 'cold' : roomC >= 27 ? 'hot' : 'comfortable',
    kettleBoiling: stove.phase === 'lit' && kettle.location === 'stove' && kettle.waterC >= 98,
    holdProgress,
  }
}
