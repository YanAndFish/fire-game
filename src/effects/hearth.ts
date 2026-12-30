import {
  Box3,
  BoxGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PointLight,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three'
import type { CabinFeedback, SimulationEvent, SimulationState } from '../simulation/index.ts'
import type { CabinView } from '../view/cabin.ts'

/** 添柴过程中要经过的两个位置。 */
interface WoodMotion {
  /** 柴块开始移动的世界坐标。 */
  readonly from: Vector3
  /** 柴块要移动到手上、木墩旁或炉膛内。 */
  readonly to: 'hand' | 'pile' | 'stove'
  /** 这段动画已经进行的秒数。 */
  elapsed: number
}

const WOOD_MOTION_SECONDS = 0.48
const FIRE_MOTION_SECONDS = 0.82

/** 用已导出的物件表现劈柴、拿放柴、炉门与温度计。 */
export function createHearthEffects({ model, scene, camera, renderer }: CabinView) {
  const node = (name: string) => model.getObjectByName(name)!
  const axe = node('Axe')
  const chopLog = node('ChopLog')
  const splitLogs = node('SplitLogs')
  const door = node('StoveDoor')
  const logs = ['FireLog1', 'FireLog2', 'FireLog3'].map(node)
  const tinder = node('FireTinder')
  const birch = node('BirchRoll')
  const matchbox = node('Matchbox')
  const mercury = node('Mercury')
  const axeRest = axe.rotation.z
  const doorRest = door.rotation.y
  const matchboxY = matchbox.position.y
  const birchY = birch.position.y
  const carried = new Group()
  const looseLog = logs[0].clone()
  // 手上的柴与炉内木柴共用几何体，只有炉内的材质会炭化。
  looseLog.traverse(node => {
    if (node instanceof Mesh) node.material = node.material.clone()
  })
  carried.add(looseLog)
  // 炉膛内的网格以炉子地面为原点。握在手上时以柴块中心定位。
  looseLog.position.sub(new Box3().setFromObject(carried).getCenter(new Vector3()))
  carried.scale.setScalar(0.77)
  scene.add(carried)

  const match = new Group()
  const shaft = new Mesh(new BoxGeometry(0.003, 0.079, 0.003), new MeshBasicMaterial({ color: '#c18e54' }))
  const head = new Mesh(new SphereGeometry(0.0042, 7, 5), new MeshBasicMaterial({ color: '#fff2bf', toneMapped: false }))
  const spark = scene.getObjectByName('MatchGlow') as PointLight
  head.position.y = 0.04
  match.add(shaft, head)
  scene.add(match)
  renderer.compile(match, camera, scene)

  const pilePosition = splitLogs.getWorldPosition(new Vector3()).add(new Vector3(0, 0.27, 0))
  const stovePosition = node('FireSource').getWorldPosition(new Vector3()).add(new Vector3(0, 0.13, 0))
  const handPosition = new Vector3()
  const handRotation = new Quaternion(0.06, 0.01, -0.13, 0.99).normalize()
  const stoveRotation = node('Stove').getWorldQuaternion(new Quaternion())
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  let woodMotion: WoodMotion | null = null
  let fireMotion = FIRE_MOTION_SECONDS
  let stoveMotion: 'add-tinder' | 'ignite' | null = null
  let chopMotion = 0
  let supplyMotion = 0
  let supply: 'birch' | 'matchbox' = 'birch'
  let mercuryLevel = 0.36

  return {
    /** 启动已生效动作的动画。把柴移到目标位置后再显示炉膛里的柴。 */
    onEvent(event: SimulationEvent) {
      if (event.type !== 'action' || reduceMotion.matches) return
      switch (event.action) {
        case 'chop':
          chopMotion = 0.22
          break
        case 'take-wood':
          woodMotion = { from: pilePosition.clone(), to: 'hand', elapsed: 0 }
          break
        case 'return-wood':
        case 'add-wood':
          woodMotion = {
            from: carried.position.clone(),
            to: event.action === 'add-wood' ? 'stove' : 'pile',
            elapsed: 0,
          }
          if (event.action === 'add-wood') {
            fireMotion = 0
            stoveMotion = null
          }
          break
        case 'take-tinder':
        case 'take-matches':
          supplyMotion = 0.36
          supply = event.action === 'take-tinder' ? 'birch' : 'matchbox'
          break
        case 'add-tinder':
        case 'ignite':
          stoveMotion = event.action
          fireMotion = 0
          break
      }
    },
    /** 同步当前持有物、余柴和温度，返回当前动画允许显示的火势。 */
    update(state: SimulationState, feedback: CabinFeedback, delta: number) {
      const reduce = reduceMotion.matches
      if (reduce) {
        woodMotion = null
        fireMotion = FIRE_MOTION_SECONDS
        chopMotion = 0
        supplyMotion = 0
      }
      if (woodMotion) {
        woodMotion.elapsed += delta
        if (woodMotion.elapsed >= WOOD_MOTION_SECONDS) woodMotion = null
      }
      fireMotion = Math.min(FIRE_MOTION_SECONDS, fireMotion + delta)
      chopMotion = Math.max(0, chopMotion - delta)
      supplyMotion = Math.max(0, supplyMotion - delta)
      const supplyLift = Math.sin(supplyMotion / 0.36 * Math.PI) * 0.078
      birch.position.y = birchY + (supply === 'birch' ? supplyLift : 0)
      matchbox.position.y = matchboxY + (supply === 'matchbox' ? supplyLift : 0)

      const chopProgress = state.holding?.action === 'chop' ? feedback.holdProgress ?? 0 : 0
      const chopArc = chopProgress < 0.72
        ? MathUtils.smoothstep(chopProgress, 0, 0.72)
        : 1 - MathUtils.smoothstep(chopProgress, 0.72, 1)
      axe.rotation.z = axeRest + (reduce ? 0 : chopArc * 0.89 - Math.sin(chopMotion / 0.22 * Math.PI) * 0.14)
      chopLog.visible = state.wood !== 'split' && chopMotion === 0
      splitLogs.visible = state.wood === 'split' && woodMotion?.to !== 'pile'

      const swing = MathUtils.smoothstep(fireMotion, 0, 0.20) * (1 - MathUtils.smoothstep(fireMotion, 0.47, FIRE_MOTION_SECONDS))
      door.rotation.y = doorRest - swing * 0.94
      const loading = woodMotion?.to === 'stove' ? 1 : 0
      for (const [index, log] of logs.entries()) log.visible = index < state.stove.logs - loading
      tinder.visible = state.stove.phase === 'primed' && (stoveMotion !== 'add-tinder' || fireMotion >= 0.24)

      carried.visible = state.wood === 'carried' || woodMotion !== null
      if (carried.visible) {
        handPosition.set(0.29, -0.31, -0.57).applyQuaternion(camera.quaternion).add(camera.position)
        if (woodMotion) {
          const time = MathUtils.smoothstep(woodMotion.elapsed, 0, WOOD_MOTION_SECONDS)
          const to = woodMotion.to === 'hand' ? handPosition : woodMotion.to === 'pile' ? pilePosition : stovePosition
          carried.position.lerpVectors(woodMotion.from, to, time)
          carried.position.y += Math.sin(time * Math.PI) * 0.14
        } else {
          carried.position.copy(handPosition)
        }
        carried.quaternion.copy(camera.quaternion).multiply(handRotation)
        if (woodMotion && woodMotion.to !== 'hand') {
          carried.quaternion.slerp(stoveRotation, MathUtils.smoothstep(woodMotion.elapsed, 0, WOOD_MOTION_SECONDS))
        }
      }

      match.visible = stoveMotion === 'ignite' && fireMotion < 0.48
      if (match.visible) {
        const reach = MathUtils.smoothstep(fireMotion, 0.09, 0.48)
        match.position.set(0.27 - 0.095 * reach, -0.26 + 0.12 * Math.sin(reach * Math.PI), -0.45 - reach * 0.46)
        match.position.applyQuaternion(camera.quaternion).add(camera.position)
        match.quaternion.copy(camera.quaternion).multiply(handRotation)
        head.getWorldPosition(spark.position)
        spark.intensity = 0.8 * MathUtils.smoothstep(fireMotion, 0.04, 0.12) * (1 - reach)
      } else if (spark.intensity !== 0) {
        spark.intensity = 0
      }
      const level = MathUtils.clamp((state.roomC + 1) / 37, 0, 1)
      mercuryLevel = reduce ? level : MathUtils.damp(mercuryLevel, level, 7, delta)
      mercury.scale.y = mercuryLevel
      return stoveMotion === 'ignite' && fireMotion < 0.26 ? 0 : feedback.fireStrength
    },
  }
}
