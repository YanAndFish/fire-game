import {
  BLOOM_ML,
  BLOOM_TICKS,
  BREW_ML,
  CHOP_TICKS,
  DRINK_ML_PER_TICK,
  LIFT_TICKS,
  GRIND_TICKS,
  MIN_POUR_C,
  STRONG_DRAFT_TICKS,
  emptyBrew,
  getCarriedItem,
  type ActionHint,
  type CabinAction,
  type CarriedItem,
  type HoldAction,
  type SimulationResult,
  type SimulationState,
} from './state.ts'

/** 一次操作的提示、条件和可见结果。 */
interface ActionRule {
  /** 动作可用时显示的文字。 */
  readonly label: string
  /** 可执行动作的姿势，省略时需要站立。 */
  readonly posture?: 'seated' | 'either'
  /** 动作需要的手持物品，省略时不检查手持物品。 */
  readonly hand?: CarriedItem | 'empty'
  /** 其余条件未满足时返回提示，条件满足时返回 undefined。 */
  readonly blocked?: (state: SimulationState) => string | undefined
}

/** 水壶还不能注水时说明下一步。 */
function waterBlock({ kettle }: SimulationState): string | undefined {
  if (!kettle.waterMl) return '水壶空了，去水龙头接水'
  if (!kettle.hasBoiled) return '先把水烧开'
  if (kettle.waterC < MIN_POUR_C) return '水凉了，把水壶放回炉上加热'
}

/** 从持有的水壶向滤杯注入指定水量。 */
function transferWater(state: SimulationState, ml: number): SimulationState {
  const waterMl = state.kettle.waterMl - ml
  return {
    ...state,
    kettle: {
      ...state.kettle,
      waterMl,
      waterC: waterMl > 0 ? state.kettle.waterC : state.roomC,
      hasBoiled: waterMl > 0 && state.kettle.hasBoiled,
    },
    brew: { ...state.brew, pouredMl: state.brew.pouredMl + ml },
  }
}

/** 短按动作在按下时执行。按住动作在时间步中推进。 */
type ActionRules = {
  readonly [Action in CabinAction]: ActionRule & (
    Action extends HoldAction
      ? { readonly apply?: never }
      : { readonly apply: (state: SimulationState) => SimulationState }
  )
}

const TAP_WATER_C = 12

const ACTIONS: ActionRules = {
  chop: {
    label: '按住劈柴',
    hand: 'empty',
    blocked: ({ wood }) => wood === 'split' ? '先拿走劈好的柴' : undefined,
  },
  'take-wood': {
    label: '拿起劈好的柴',
    hand: 'empty',
    blocked: ({ wood }) => wood !== 'split' ? '先到劈柴台劈柴' : undefined,
    apply: (state) => ({ ...state, wood: 'carried' }),
  },
  'return-wood': {
    label: '放回劈好的柴',
    hand: 'wood',
    apply: (state) => ({ ...state, wood: 'split' }),
  },
  'add-wood': {
    label: '把柴放进炉膛',
    hand: 'wood',
    blocked: ({ stove }) => stove.logs >= 3 ? '炉里已有三块柴' : undefined,
    apply: (state) => ({ ...state, wood: 'none', stove: { ...state.stove, logs: state.stove.logs + 1 } }),
  },
  'take-tinder': {
    label: '拿起桦皮卷',
    hand: 'empty',
    blocked: ({ hasTinder }) => hasTinder ? '口袋里已有桦皮卷' : undefined,
    apply: (state) => ({ ...state, hasTinder: true }),
  },
  'take-matches': {
    label: '拿起火柴盒',
    hand: 'empty',
    blocked: ({ hasMatches }) => hasMatches ? '口袋里已有火柴' : undefined,
    apply: (state) => ({ ...state, hasMatches: true }),
  },
  'add-tinder': {
    label: '放入引火物',
    hand: 'empty',
    blocked: ({ stove, hasTinder }) => {
      if (stove.phase === 'lit') return '炉火已经点着了'
      if (stove.phase === 'primed') return '炉里已有引火物，可以划火柴'
      if (stove.logs === 0) return '先把柴放进炉膛'
      if (!hasTinder) return '先到入口旁的小桌拿桦皮'
    },
    apply: (state) => ({ ...state, stove: { ...state.stove, phase: 'primed' } }),
  },
  ignite: {
    label: '划火柴点火',
    hand: 'empty',
    blocked: ({ stove, window, hasMatches }) => {
      if (stove.phase === 'lit') return '炉火已经点着了'
      if (stove.logs === 0) return '先把柴放进炉膛'
      if (stove.phase !== 'primed') return '先放入引火物'
      if (window.openTicks >= STRONG_DRAFT_TICKS) return '风太大，关窗后再点火'
      if (!hasMatches) return '先到入口旁的小桌拿火柴'
    },
    apply: (state) => ({ ...state, stove: { ...state.stove, phase: 'lit' } }),
  },
  'toggle-window': {
    label: '开关窗',
    posture: 'either',
    apply: (state) => ({ ...state, window: { open: !state.window.open, openTicks: 0 } }),
  },
  'fill-kettle': {
    label: '给水壶装水',
    blocked: (state) => {
      const { kettle } = state
      const item = getCarriedItem(state)
      if (item && item !== 'kettle') return '先放下手中的物品'
      if (kettle.location === 'stove') return '先从炉顶提起水壶'
      if (kettle.location === 'rest') return '先从手冲台提起水壶'
      if (kettle.waterMl >= BREW_ML) return '壶已装满，对准水槽可以倒掉'
    },
    apply: (state) => {
      const { waterMl, waterC } = state.kettle
      const mixed = (waterMl * waterC + (BREW_ML - waterMl) * TAP_WATER_C) / BREW_ML
      return { ...state, kettle: { location: 'hand', waterMl: BREW_ML, waterC: mixed, hasBoiled: false } }
    },
  },
  'empty-kettle': {
    label: '倒掉壶里的水',
    hand: 'kettle',
    blocked: ({ kettle }) => kettle.waterMl === 0 ? '壶里没有水' : undefined,
    apply: (state) => ({
      ...state,
      kettle: { location: 'hand', waterMl: 0, waterC: state.roomC, hasBoiled: false },
    }),
  },
  'set-kettle-on-stove': {
    label: '把水壶放上炉顶',
    hand: 'kettle',
    blocked: ({ kettle }) => kettle.waterMl === 0 ? '先给水壶装水' : undefined,
    apply: (state) => ({ ...state, kettle: { ...state.kettle, location: 'stove' } }),
  },
  'take-kettle-from-stove': {
    label: '从炉顶提起水壶',
    hand: 'empty',
    blocked: ({ kettle }) => kettle.location !== 'stove' ? '炉顶没有水壶' : undefined,
    apply: (state) => ({ ...state, kettle: { ...state.kettle, location: 'hand' } }),
  },
  'set-kettle-down': {
    label: '把水壶放在手冲台',
    hand: 'kettle',
    apply: (state) => ({ ...state, kettle: { ...state.kettle, location: 'rest' } }),
  },
  'take-kettle-from-rest': {
    label: '从手冲台提起水壶',
    hand: 'empty',
    blocked: ({ kettle }) => kettle.location !== 'rest' ? '手冲台上没有水壶' : undefined,
    apply: (state) => ({ ...state, kettle: { ...state.kettle, location: 'hand' } }),
  },
  'take-beans': {
    label: '取一份咖啡豆',
    hand: 'empty',
    blocked: ({ brew }) => brew.dose !== 'none' ? '这一杯已经取过豆了' : undefined,
    apply: (state) => ({ ...state, brew: { ...state.brew, dose: 'beans' } }),
  },
  grind: {
    label: '按住研磨咖啡豆',
    hand: 'empty',
    blocked: ({ brew }) => {
      if (brew.dose === 'none') return '先取一份咖啡豆'
      if (brew.dose !== 'beans') return '咖啡豆已经磨好了'
    },
  },
  'add-filter': {
    label: '把滤纸放入滤杯',
    hand: 'empty',
    blocked: ({ brew }) => brew.hasFilter ? '滤杯里已有滤纸' : undefined,
    apply: (state) => ({ ...state, brew: { ...state.brew, hasFilter: true } }),
  },
  'add-grounds': {
    label: '把咖啡粉倒入滤杯',
    hand: 'empty',
    blocked: ({ brew }) => {
      if (!brew.hasFilter) return '先把滤纸放入滤杯'
      if (brew.dose === 'in-filter') return '滤杯里已有咖啡粉'
      if (brew.dose !== 'ground') return '先磨好咖啡豆'
    },
    apply: (state) => ({ ...state, brew: { ...state.brew, dose: 'in-filter' } }),
  },
  bloom: {
    label: '注入少量热水闷蒸',
    hand: 'kettle',
    blocked: (state) => {
      if (state.brew.cup === 'side-table') return '先把边桌上的杯子放回手冲台'
      if (state.brew.dose !== 'in-filter') return '先在滤杯里放好滤纸和咖啡粉'
      if (state.brew.pouredMl > 0) return '这杯咖啡已开始闷蒸'
      if (state.kettle.waterMl < BLOOM_ML) return '闷蒸用水不足，去水龙头补水'
      return waterBlock(state)
    },
    apply: (state) => {
      const next = transferWater(state, BLOOM_ML)
      return { ...next, brew: { ...next.brew, bloomTicksLeft: BLOOM_TICKS } }
    },
  },
  pour: {
    label: '按住继续注水',
    hand: 'kettle',
    blocked: (state) => {
      const { brew } = state
      if (brew.cup === 'side-table') return '杯子在边桌上'
      if (brew.pouredMl === 0) return '先为咖啡闷蒸'
      if (brew.bloomTicksLeft > 0) return '等咖啡闷蒸完再注水'
      if (brew.pouredMl === BREW_ML) return '咖啡已经冲好了'
      return waterBlock(state)
    },
  },
  'take-cup': {
    label: '拿起咖啡',
    hand: 'empty',
    blocked: ({ brew }) => {
      if (brew.cup === 'empty') return '先冲好咖啡'
      if (brew.cup !== 'dripper') return '手冲台上没有咖啡'
    },
    apply: (state) => ({ ...state, brew: { ...state.brew, cup: 'hand' } }),
  },
  'set-cup-down': {
    label: '把杯子放在边桌',
    posture: 'either',
    hand: 'cup',
    apply: (state) => ({ ...state, brew: { ...state.brew, cup: 'side-table' } }),
  },
  'take-cup-from-table': {
    label: '从边桌拿起杯子',
    posture: 'either',
    hand: 'empty',
    blocked: ({ brew }) => brew.cup !== 'side-table' ? '边桌上没有杯子' : undefined,
    apply: (state) => ({ ...state, brew: { ...state.brew, cup: 'hand' } }),
  },
  'return-cup': {
    label: '把空杯放回手冲台',
    hand: 'cup',
    blocked: ({ brew }) => brew.pouredMl > 0 ? '杯子里还有咖啡' : undefined,
    apply: (state) => ({ ...state, brew: { ...state.brew, cup: 'empty' } }),
  },
  sit: {
    label: '坐在窗边',
    apply: (state) => ({ ...state, seat: 'chair' }),
  },
  'sit-bench': {
    label: '坐在长椅上',
    apply: (state) => ({ ...state, seat: 'bench' }),
  },
  stand: {
    label: '起身',
    posture: 'seated',
    apply: (state) => ({ ...state, seat: null }),
  },
  drink: {
    label: '按住喝咖啡',
    posture: 'either',
    hand: 'cup',
    blocked: ({ brew }) => brew.pouredMl === 0 ? '杯子已经空了' : undefined,
  },
}

const MISSING_ITEM: Record<CarriedItem, string> = {
  wood: '先拿起劈好的柴',
  kettle: '先提起水壶',
  cup: '先拿起杯子',
}

/** 判断该动作是否要在按住期间分步执行。 */
function isHoldAction(action: CabinAction): action is HoldAction {
  return ACTIONS[action].apply === undefined
}

/** 返回当前动作的名称或第一项未满足的条件。 */
export function getActionHint(state: SimulationState, action: CabinAction): ActionHint {
  const rule = ACTIONS[action]
  const mode = isHoldAction(action) ? 'hold' : 'press'
  const item = getCarriedItem(state)
  let blocked
  if (state.paused) {
    blocked = '先回到游戏'
  } else if (state.seat && !rule.posture) {
    blocked = action === 'sit' || action === 'sit-bench' ? '已经坐下了' : '先起身'
  } else if (!state.seat && rule.posture === 'seated') {
    blocked = '已经站起来了'
  } else if (rule.hand === 'empty' && item) {
    blocked = '先放下手中的物品'
  } else if (rule.hand && rule.hand !== 'empty' && rule.hand !== item) {
    blocked = MISSING_ITEM[rule.hand]
  } else {
    blocked = rule.blocked?.(state)
  }

  let label = rule.label
  if (action === 'toggle-window') label = state.window.open ? '关窗' : '开窗'
  if (action === 'fill-kettle' && state.kettle.waterMl > 0) label = '给水壶补满水'
  return { enabled: blocked === undefined, mode, message: blocked ?? label }
}

/** 执行短按或开始按住，同一按住动作的重复按键不会重置进度。 */
export function interact(state: SimulationState, action: CabinAction): SimulationResult {
  if (state.holding?.action === action) return { state, events: [] }
  const idle = state.holding ? { ...state, holding: null } : state
  const hint = getActionHint(idle, action)
  if (!hint.enabled) return { state: idle, events: [{ type: 'blocked', action, message: hint.message }] }

  if (!isHoldAction(action)) return { state: ACTIONS[action].apply(idle), events: [{ type: 'action', action }] }
  return { state: { ...idle, holding: { action, ticks: 0 } }, events: [] }
}

/** 推进一小段按住动作，动作完成或条件变化时松开。 */
export function tickHold(state: SimulationState): SimulationResult {
  if (!state.holding) return { state, events: [] }
  const { action, ticks } = state.holding
  const hint = getActionHint(state, action)
  if (!hint.enabled) {
    return { state: { ...state, holding: null }, events: [{ type: 'blocked', action, message: hint.message }] }
  }

  let next: SimulationState = { ...state, holding: { action, ticks: ticks + 1 } }
  switch (action) {
    case 'drink': {
      if (ticks < LIFT_TICKS) return { state: next, events: [] }
      const pouredMl = state.brew.pouredMl - DRINK_ML_PER_TICK
      if (pouredMl > 0) {
        return { state: { ...next, brew: { ...state.brew, pouredMl } }, events: [] }
      }
      next = { ...next, brew: { ...emptyBrew(), cup: 'hand' } }
      break
    }
    case 'chop':
      if (ticks + 1 < CHOP_TICKS) return { state: next, events: [] }
      next = { ...next, wood: 'split' }
      break
    case 'grind': {
      const grindTicks = state.brew.grindTicks + 1
      const dose = grindTicks >= GRIND_TICKS ? 'ground' : 'beans'
      next = { ...next, brew: { ...next.brew, grindTicks, dose } }
      if (dose === 'beans') return { state: next, events: [] }
      break
    }
    case 'pour':
      next = transferWater(next, 1)
      if (next.brew.pouredMl < BREW_ML) {
        if (next.kettle.waterMl > 0) return { state: next, events: [] }
        return {
          state: { ...next, holding: null },
          events: [{ type: 'blocked', action, message: '壶已空，补水烧开后可以接着冲' }],
        }
      }
      next = { ...next, brew: { ...next.brew, cup: 'dripper' } }
      break
  }

  return { state: { ...next, holding: null }, events: [{ type: 'action', action }] }
}
