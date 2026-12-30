import { MathUtils, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three'
import {
  getCabinFeedback, type SimulationEvent, type SimulationState,
} from '../simulation/index.ts'
import { BREW_ML } from '../simulation/state.ts'
import { createHandClearance, lowerCupOverArmrest } from './hand-clearance.ts'
import { createCoffeeSound, type CoffeeAudio } from './sound.ts'
import { createSteam, createWaterStream } from './water.ts'

/** 手冲画面需要的木屋场景。 */
interface CoffeeView {
  /** GLB 根节点，器具和操作位置都从这里查找。 */
  model: Object3D
  /** 已更新位置和朝向的第一人称相机。 */
  camera: PerspectiveCamera
  /** 用于放置水流和蒸汽的场景。 */
  scene: Scene
  /** 木屋的共用播放器。省略时只更新画面。 */
  audio?: CoffeeAudio
}

const UP = new Vector3(0, 1, 0)
const PORT = new Vector3(0, 0, 1)
const CUP_HAND = new Vector3(0.22, -0.31, -0.51)
const KETTLE_HAND = new Vector3(0.30, -0.38, -0.61)
const LID_OPEN = new Vector3(0.116, 0.054, 0)
const SIP_POSE = new Vector3(0.065, -0.16, -0.235)
const FILL_SECONDS = 1.25
const BLOOM_SECONDS = 1.16
const SIP_SECONDS = 1.04

/** 让咖啡器具跟随游戏状态。短按动作由已生效的模拟事件驱动。 */
export function createCoffeeEffects({ model, camera, scene, audio }: CoffeeView) {
  const restore: (() => void)[] = []

  /** 读取模型部件并记录创建模块之前的位置和可见性。 */
  function part(name: string) {
    const node = model.getObjectByName(name)
    if (!node) throw new Error(`木屋模型缺少 ${name} 节点`)
    const { position, quaternion, scale, visible } = node
    const originalPosition = position.clone()
    const originalRotation = quaternion.clone()
    const originalScale = scale.clone()
    restore.push(() => {
      node.position.copy(originalPosition)
      node.quaternion.copy(originalRotation)
      node.scale.copy(originalScale)
      node.visible = visible
    })
    return node
  }

  const kettle = part('Kettle')
  const spout = part('Spout')
  const lid = model.getObjectByName('KettleLid') ? part('KettleLid') : null
  const cup = part('Cup')
  const liquid = part('CoffeeInCup')
  const brewer = part('Brewer')
  const paper = part('FilterPaper')
  const grounds = part('CoffeeGrounds')
  const wet = part('WetGrounds')
  const jar = part('BeanJar')
  const handle = part('GrinderHandle')
  const paperStack = part('PaperStack')
  const faucet = part('Faucet')
  const stove = part('StoveTop')
  const table = part('SideTable')
  const water = createWaterStream(scene)
  const steam = createSteam(scene)
  const sound = audio && createCoffeeSound(audio)

  const kettleRest = kettle.position.clone()
  const kettleRestRotation = kettle.quaternion.clone()
  const kettleScale = kettle.scale.clone()
  const clearKettle = createHandClearance(kettle, camera)
  const cupRest = cup.position.clone()
  const cupRestRotation = cup.quaternion.clone()
  const cupScale = cup.scale.clone()
  const clearCup = createHandClearance(cup, camera)
  const brewerRest = brewer.position.clone()
  const paperRest = paper.position.clone()
  const jarRest = jar.position.clone()
  const jarRotation = jar.quaternion.clone()
  const handleRotation = handle.quaternion.clone()
  const lidRest = lid?.position.clone()
  const lidRotation = lid?.quaternion.clone()
  const source = faucet.getWorldPosition(new Vector3())
  const fillPose = model.worldToLocal(source.clone()).add(new Vector3(0, -0.245, 0))
  const sinkRest = fillPose.clone()
  sinkRest.y = 0.735
  const spoutOffset = kettle.worldToLocal(spout.getWorldPosition(new Vector3()))
  const sideTable = model.worldToLocal(table.getWorldPosition(new Vector3()))
  const stoveTop = model.worldToLocal(stove.getWorldPosition(new Vector3()))
  const sparePaper = paperStack.getWorldPosition(new Vector3()).add(new Vector3(0, 0.029, 0))
  const kettlePlaces = { sink: sinkRest, stove: stoveTop, rest: kettleRest }

  const direction = new Vector3()
  const target = new Vector3()
  const aim = new Vector3()
  const tip = new Vector3()
  const destination = new Vector3()
  const desiredRotation = new Quaternion()
  const tilt = new Quaternion()
  let time = 0
  let ready = false
  let filterTravel = 0
  let handleSpeed = 0
  let handleAngle = 0
  let fill = 0
  let bloom = 0
  let sip = 0
  let addPaper = 0
  let beans = 0
  let kettleSteam = 0
  let brewerSteam = 0
  let cupHeatSeconds = 0
  let flow: 'fill' | 'pour' | null = null

  return {
    /** 播放一次已完成的接水、闷蒸、取豆、放纸或饮用动作。 */
    onEvent(event: SimulationEvent) {
      sound?.onEvent(event)
      if (event.type !== 'action') return
      switch (event.action) {
        case 'fill-kettle':
          fill = FILL_SECONDS
          break
        case 'set-kettle-down':
        case 'set-kettle-on-stove':
          fill = 0
          bloom = 0
          break
        case 'bloom':
          bloom = BLOOM_SECONDS
          break
        case 'pour':
          cupHeatSeconds = 150
          break
        case 'drink':
          sip = SIP_SECONDS
          break
        case 'add-filter':
          addPaper = 0.50
          break
        case 'take-beans':
          beans = 0.7
          break
      }
    },

    /** 返回画面里当前可见的水流，供声音和交互反馈读取。 */
    get flow() { return flow },

    /** 按秒推进器具、蒸汽和水流。暂停时冻结画面。 */
    update(state: SimulationState, delta: number) {
      if (state.paused && ready) return
      const dt = Math.min(Math.max(delta, 0), 0.05)
      const ease = ready ? 1 - Math.exp(-dt * 13) : 1
      time += dt
      fill = Math.max(0, fill - dt)
      bloom = Math.max(0, bloom - dt)
      sip = Math.max(0, sip - dt)
      addPaper = Math.max(0, addPaper - dt)
      beans = Math.max(0, beans - dt)
      const { brew, holding } = state
      const worldDirection = camera.getWorldDirection(direction)
      const yaw = Math.atan2(-worldDirection.x, -worldDirection.z)
      const grinding = holding?.action === 'grind'
      handleSpeed = MathUtils.damp(handleSpeed, grinding ? 10.4 : 0, grinding ? 14 : 26, dt)
      if (handleSpeed < 0.01) handleSpeed = 0
      handleAngle = (handleAngle + dt * handleSpeed) % (2 * Math.PI)
      handle.quaternion.setFromAxisAngle(UP, handleAngle).multiply(handleRotation)
      const jarLift = Math.sin(Math.PI * beans / 0.7)
      jar.position.copy(jarRest).addScaledVector(UP, 0.06 * jarLift)
      jar.quaternion.copy(jarRotation).multiply(tilt.setFromAxisAngle(PORT, -0.24 * jarLift))

      const movingBrewer = brew.cup === 'hand' || brew.cup === 'side-table' || sip > 0
      filterTravel = ready ? MathUtils.damp(filterTravel, movingBrewer ? 1 : 0, 9, dt) : Number(movingBrewer)
      const slide = MathUtils.smoothstep(filterTravel, 0.13, 0.86)
      brewer.position.copy(brewerRest)
      brewer.position.x -= 0.195 * slide
      brewer.position.z -= 0.145 * slide
      // 先提起滤杯越过陶杯沿，再移到台面。
      brewer.position.y += 0.102 * Math.sin(filterTravel * Math.PI) - 0.122 * slide
      paper.visible = brew.hasFilter
      const paperDrop = MathUtils.smoothstep(addPaper / 0.50, 0, 1)
      paper.position.copy(paperRest)
      if (paperDrop > 0) {
        aim.copy(sparePaper).addScaledVector(UP, 0.09 * Math.sin(Math.PI * paperDrop))
        paper.position.lerp(brewer.worldToLocal(aim), paperDrop)
      }
      const wetted = brew.pouredMl > 0
      grounds.visible = brew.dose === 'in-filter' && !wetted
      wet.visible = brew.dose === 'in-filter' && wetted
      wet.scale.y = 0.92 + 0.08 * Math.sin(time * 3.4) * (bloom > 0 ? 1 : 0)

      cup.visible = true
      const isSipping = sip > 0
      const holdingCup = brew.cup === 'hand' || isSipping
      liquid.visible = brew.pouredMl > 0 || (isSipping && sip > SIP_SECONDS * 0.40)
      liquid.position.y = 0.030 + 0.073 * (isSipping ? 1 : brew.pouredMl / BREW_ML)
      if (holdingCup) {
        const rise = isSipping ? MathUtils.smoothstep(1 - sip / SIP_SECONDS, 0, 0.48) : 0
        target.copy(CUP_HAND).lerp(SIP_POSE, rise)
        model.worldToLocal(camera.localToWorld(target))
        desiredRotation.setFromAxisAngle(UP, yaw)
        tilt.setFromAxisAngle(PORT, -0.35 * rise)
        desiredRotation.multiply(tilt)
        // 杯子靠近视线下沿时归位，避免从座位飞回手冲台。
        if (sip > 0 && sip < 0.20) cup.visible = false
      } else {
        target.copy(brew.cup === 'side-table' ? sideTable : cupRest)
        if (brew.cup === 'side-table') desiredRotation.setFromAxisAngle(UP, -1.32)
        else desiredRotation.copy(cupRestRotation)
      }
      if (!cup.visible) {
        cup.position.copy(cupRest)
        cup.quaternion.copy(cupRestRotation)
        cup.scale.copy(cupScale)
      } else {
        cup.position.lerp(target, ease)
        cup.quaternion.slerp(desiredRotation, ease)
        cup.scale.lerp(cupScale, ease)
        if (holdingCup) clearCup(state.seated)
        else if (state.seated && brew.cup === 'side-table') lowerCupOverArmrest(cup, sideTable)
      }

      const holdingKettle = state.kettle.location === 'hand'
      const pouring = holdingKettle && (holding?.action === 'pour' || bloom > 0)
      const filling = holdingKettle && fill > 0 && !pouring
      desiredRotation.copy(kettleRestRotation)
      if (pouring) {
        // 水流稍微没入粉床，闷蒸时随湿粉的高度移动。
        if (wetted) wet.localToWorld(destination.set(0, .002, 0))
        else grounds.getWorldPosition(destination)
        destination.x += 0.009 * Math.sin(time * 4)
        destination.z += 0.009 * Math.cos(time * 4)
        aim.copy(destination)
        model.worldToLocal(aim)
        model.worldToLocal(camera.getWorldPosition(direction)).sub(aim)
        // 把壶身偏向一侧，让玩家从壶旁看到壶嘴和进水位置。
        const facing = Math.atan2(-direction.z, direction.x) + 1.21
        desiredRotation.setFromAxisAngle(UP, facing)
        tilt.setFromAxisAngle(PORT, 0.54 + 0.033 * Math.sin(time * 2.2))
        desiredRotation.multiply(tilt)
        // 由壶嘴反算壶底的位置。转动或松手时水流也以实际壶嘴为起点。
        target.copy(aim).addScaledVector(UP, 0.175)
          .sub(tip.copy(spoutOffset).applyQuaternion(desiredRotation))
      } else if (filling) {
        target.copy(fillPose)
      } else if (holdingKettle) {
        model.worldToLocal(camera.localToWorld(target.copy(KETTLE_HAND)))
        desiredRotation.setFromAxisAngle(UP, yaw + 0.36)
      } else {
        target.copy(kettlePlaces[state.kettle.location])
      }
      kettle.position.lerp(target, ease)
      kettle.quaternion.slerp(desiredRotation, ease)
      kettle.scale.lerp(kettleScale, ease)
      if (holdingKettle && !pouring && !filling) clearKettle(state.seated)
      if (lid && lidRest && lidRotation) {
        target.copy(lidRest)
        if (filling) target.add(LID_OPEN)
        lid.position.lerp(target, ease)
        desiredRotation.copy(lidRotation)
        if (filling) desiredRotation.multiply(tilt.setFromAxisAngle(PORT, -0.7))
        lid.quaternion.slerp(desiredRotation, ease)
      }

      flow = null
      if (pouring) {
        spout.getWorldPosition(tip)
        const rise = tip.y - destination.y
        if (rise >= 0.085 && rise < 0.24 && Math.hypot(tip.x - destination.x, tip.z - destination.z) < 0.075) {
          water.draw(tip, destination, time, false)
          flow = 'pour'
        }
      } else if (filling && fill > 0.16) {
        kettle.localToWorld(destination.set(0, 0.181, 0))
        if (Math.hypot(source.x - destination.x, source.z - destination.z) < 0.065) {
          water.draw(source, destination, time, true)
          flow = 'fill'
        }
      }
      if (flow === null) water.hide()

      sound?.update(state, flow, kettle.getWorldPosition(tip).distanceTo(camera.getWorldPosition(direction)))

      const feedback = getCabinFeedback(state)
      const hot = state.kettle.waterMl ? MathUtils.smoothstep(state.kettle.waterC, 66, 99) : 0
      kettleSteam = MathUtils.damp(kettleSteam, hot, 2.7, dt)
      brewerSteam = MathUtils.damp(brewerSteam, brew.bloomTicksLeft || flow === 'pour' ? 0.72 : 0, 2.1, dt)
      kettle.localToWorld(tip.set(0.036, 0.208, 0))
      steam.draw(0, tip, time, kettleSteam, feedback.draftStrength)
      wet.getWorldPosition(tip)
      steam.draw(1, tip, time, brewerSteam, feedback.draftStrength)
      cupHeatSeconds = Math.max(0, cupHeatSeconds - dt)
      cup.localToWorld(tip.set(0, 0.123, 0))
      const cupSteam = cup.visible && brew.cup !== 'empty' ? 0.60 * Math.sqrt(cupHeatSeconds / 150) : 0
      steam.draw(2, tip, time, cupSteam, feedback.draftStrength)
      ready = true
    },

    /** 释放水流与蒸汽资源，并将器具放回创建模块前的位置。 */
    dispose() {
      sound?.dispose()
      water.dispose()
      steam.dispose()
      for (const reset of restore) reset()
    },
  }
}
