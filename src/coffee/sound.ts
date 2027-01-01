import { MathUtils } from 'three'
import { LIFT_TICKS } from '../simulation/state.ts'
import type { createCabinAudio } from '../effects/audio.ts'
import type { CabinAction, SimulationEvent, SimulationState } from '../simulation/index.ts'

/** 从木屋的共用播放器取得手冲音效需要的操作。 */
export type CoffeeAudio = Pick<ReturnType<typeof createCabinAudio>, 'preload' | 'play' | 'setLoop'>

const ACTION_SOUND: Partial<Record<CabinAction, string>> = {
  'take-beans': 'beans',
  'take-kettle-from-rest': 'cup',
  'take-kettle-from-stove': 'cup',
  'set-kettle-down': 'cup',
  'set-kettle-on-stove': 'cup',
  'take-cup': 'cup',
  'return-cup': 'cup',
  'set-cup-down': 'cup',
  'take-cup-from-table': 'cup',
}

/** 让手冲声音跟随成功动作、水温和水流。 */
export function createCoffeeSound(audio: CoffeeAudio) {
  let nextSip = 0
  audio.preload(['boil', 'grind', 'pour', 'beans', 'cup', 'sip'])

  return {
    /** 动作生效后播放相应的短音。 */
    onEvent(event: SimulationEvent) {
      if (event.type !== 'action') return
      const sound = ACTION_SOUND[event.action]
      if (sound) audio.play(sound, sound === 'beans' ? .18 : .28)
    },
    /** 用壶到玩家的距离衰减沸水声。接水声比手冲水流轻。 */
    update(state: SimulationState, flow: 'fill' | 'pour' | null, kettleDistance: number) {
      const { kettle, holding, stove } = state
      // 第一口在杯沿到嘴边时响起，短促松开再按也要等上一次吞咽结束。
      if (holding?.action === 'drink' && holding.ticks > LIFT_TICKS && state.ticks >= nextSip) {
        audio.play('sip', .24)
        nextSip = state.ticks + 32
      }
      const onFire = kettle.location === 'stove' && stove.phase === 'lit' && kettle.waterMl > 0
      const nearBoil = onFire ? MathUtils.smoothstep(kettle.waterC, 87, 99) : 0
      const distanceGain = 1 / (1 + .25 * kettleDistance)
      audio.setLoop('boil', .40 * nearBoil * distanceGain)
      audio.setLoop('grind', holding?.action === 'grind' ? .26 : 0)
      audio.setLoop('pour', flow === 'pour' ? .39 : flow === 'fill' ? .33 : 0)
    },
    /** 离开场景时淡出手冲循环音。 */
    dispose() {
      for (const name of ['boil', 'grind', 'pour']) audio.setLoop(name, 0)
    },
  }
}
