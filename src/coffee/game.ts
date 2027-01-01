import { Vector3 } from 'three'
import type { SimulationState } from '../simulation/index.ts'
import { BLOOM_ML, MIN_POUR_C } from '../simulation/state.ts'
import { createSeating, SEAT_COLLIDER } from '../seating/seat.ts'
import type { CabinExtension, CabinExtensionContext } from '../world/game.ts'
import { createCoffeeTargets } from './actions.ts'
import { createCoffeeEffects } from './effects.ts'

/** 在玩家打开帮助时提示一项当前可做的操作。 */
export function coffeeSuggestion({ brew, kettle, stove, wood, roomC, window, seat }: SimulationState): string | null {
  if (brew.cup === 'hand' && brew.pouredMl > 0) return '按住喝咖啡，松开就停。可以边走边喝，也可以坐下来慢慢喝。'
  if (seat === 'bench') return '起身后可以走回手冲台。'
  if (seat === 'chair') return '看向左边的窗格可以开关窗户。看向边桌可以取放杯子。'
  if (wood === 'carried' || (roomC >= 27 && !window.open)) return null
  if (brew.cup === 'hand' && !brew.pouredMl) return '对准手冲台上的滤杯，把空杯放回去。'
  if (brew.cup === 'side-table' && !brew.pouredMl) {
    return kettle.location === 'hand' ? '先放下水壶，再从边桌拿起空杯。' : '从边桌拿起空杯，放回手冲台。'
  }
  if (brew.cup === 'side-table') {
    return kettle.location === 'hand'
      ? '先把水壶放回手冲台，再拿起边桌上的杯子。'
      : '杯子在边桌上。可以拿起它到窗前坐下。'
  }
  if (brew.cup === 'dripper') {
    return kettle.location === 'hand' ? '先把水壶放回台面，再拿起滤杯下面的咖啡。' : '拿起滤杯下面的咖啡。'
  }
  const needsHeat = !kettle.hasBoiled || kettle.waterC < MIN_POUR_C
  if (kettle.location === 'hand') {
    if (!kettle.waterMl) return '对准水龙头给水壶装水。'
    if (kettle.waterMl < BLOOM_ML && !brew.pouredMl) return '对准水龙头补满水，再放上炉顶烧开。'
    if (needsHeat) {
      return stove.phase === 'lit' ? '把水壶放上炉顶加热。' : '先把水壶放上炉顶，再生火。'
    }
    if (brew.dose !== 'in-filter') return '把水壶放回台面，再准备滤纸和咖啡粉。'
    if (brew.bloomTicksLeft > 0) return '等咖啡粉闷蒸完，再对准滤杯持续注水。'
    return brew.pouredMl > 0 ? '对准滤杯，按住注水。松手可以停下。' : '对准滤杯，注入少量热水闷蒸。'
  }
  if (wood === 'split' || (stove.phase !== 'lit' && needsHeat)) return null
  if (kettle.location === 'sink') return '去手冲台，对准水龙头给水壶装水。也可以先取豆研磨。'
  if (brew.dose === 'none') return '对准手冲台上的豆罐，取一份咖啡豆。'
  if (brew.dose === 'beans') return '对准手磨，按住研磨咖啡豆。'
  if (!brew.hasFilter) return '对准滤杯或旁边的滤纸，放入一张滤纸。'
  if (brew.dose === 'ground') return '对准滤杯，把磨好的咖啡粉倒进去。'
  if (kettle.location === 'rest') return '从台面提起水壶。'
  return needsHeat ? '水壶正在加热。水开后从炉顶提起。' : '从炉顶提起水壶。'
}

/** 将手冲和座位接到木屋共用的输入、提示和音频。 */
export function createCoffeeGame({ view, audio, targets, notify }: CabinExtensionContext): CabinExtension {
  const coffeeTargets = createCoffeeTargets()
  const sideTable = coffeeTargets.find(({ id }) => id === 'SideTable')!
  const windows = targets.filter(({ id }) => id === 'WindowInteraction' || id === 'OpenWindowFrame')
  const seating = createSeating(view, windows, sideTable)
  // 长椅离边桌和窗户都很远。喝咖啡和起身使用单独的按键。
  const benchTargets = [] as const
  const paper = view.model.getObjectByName('PaperStack')!
  targets.push(...coffeeTargets, {
    id: 'PaperStack',
    host: 'Counter',
    normal: new Vector3(1, 0, 0),
    radius: 0.11,
    position: paper.getWorldPosition(new Vector3()).add(new Vector3(0, 0.056, 0)),
    action: () => 'add-filter',
    visible: ({ brew }) => !brew.hasFilter,
  })
  const effects = createCoffeeEffects({ ...view, audio })

  return {
    update: effects.update,
    get kettleBusy() { return effects.kettleBusy },
    onEvent(event, state) {
      effects.onEvent(event)
      if (event.type === 'boiled') notify('水开了')
      if (event.type !== 'action') return
      seating.setSeat(state.seat)
      if (event.action === 'grind') notify('咖啡豆磨好了')
      if (event.action === 'empty-kettle') notify('水已倒空')
      if (event.action === 'drink') notify('可以把空杯放在边桌，或带回手冲台')
      if (event.action === 'pour') notify('咖啡冲好了')
    },
    suggestion: coffeeSuggestion,
    aimTargets: ({ seat }) => seat === 'chair' ? seating.seatedTargets : seat === 'bench' ? benchTargets : undefined,
    aimCollider: ({ seat }) => seat === 'chair' ? SEAT_COLLIDER : undefined,
  }
}
