import type { CabinAction } from '../simulation/index.ts'

const HEARTH_SOUNDS = ['night', 'wind', 'hearth', 'handle', 'chop', 'wood', 'match', 'step', 'step2'] as const
const ACTION_SOUND: Partial<Record<CabinAction, [string, number]>> = {
  'toggle-window': ['handle', .47],
  chop: ['chop', .45],
  'add-wood': ['wood', .37],
  ignite: ['match', .52],
}

/** 近处能听清爆裂声。距离增加时，室内反射的部分让炉火声传到门边。 */
export function hearthGain(strength: number, distance: number) {
  return Math.sqrt(strength) * (.30 + .76 / (1 + .38 * distance))
}

/** 已启动的持续声音及其当前目标音量。 */
interface SoundLoop {
  /** 用于调节单条循环音量的节点。 */
  readonly gain: GainNode
  /** 目标音量。只在音量发生可闻变化时更新渐变。 */
  volume: number
}

/** 管理木屋中的声音。播放前需先在真实用户操作中解锁。 */
export function createCabinAudio(directory: string) {
  const downloads = new Map<string, Promise<ArrayBuffer | undefined>>()
  const decoding = new Set<string>()
  const buffers = new Map<string, AudioBuffer>()
  const loops = new Map<string, SoundLoop>()
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let paused = false
  let muted = false
  let footDistance = 0.18
  let alternate = false

  /** 下载 MP3，解锁后交给 Web Audio 解码。 */
  function preload(names: readonly string[]) {
    for (const name of names) {
      if (downloads.has(name)) continue
      downloads.set(name, fetch(`${directory}${name}.mp3`).then((response) =>
        response.ok ? response.arrayBuffer() : undefined,
      ).catch(() => undefined))
      if (context) decode(context, name)
    }
  }

  /** 每种声音在当前页面只解码一次。 */
  function decode(audio: AudioContext, name: string) {
    const file = downloads.get(name)
    if (!file || decoding.has(name)) return
    decoding.add(name)
    void file.then((bytes) => bytes && audio.decodeAudioData(bytes)).then((buffer) => {
      if (buffer) buffers.set(name, buffer)
    }).catch(() => {})
  }

  /** 把全局音量平滑地调整到静音或日常播放音量。 */
  function updateMute() {
    if (!context || !master) return
    master.gain.setTargetAtTime(muted ? 0 : 0.78, context.currentTime, 0.055)
  }

  /** 播放已经读入的一次性音效。 */
  function play(name: string, volume = 0.32) {
    const buffer = buffers.get(name)
    if (!context || !master || !buffer || paused || muted) return
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = volume
    source.connect(gain).connect(master)
    source.addEventListener('ended', () => {
      source.disconnect()
      gain.disconnect()
    }, { once: true })
    source.start()
  }

  preload(HEARTH_SOUNDS)

  return {
    preload,
    play,
    /** 当前是否静音。 */
    get muted() { return muted },
    /** 在点击或按键时创建声音输出，并开始解码已下载的声音。 */
    unlock() {
      if (!context) {
        if (typeof AudioContext === 'undefined') return
        context = new AudioContext()
        master = context.createGain()
        master.gain.value = muted ? 0 : 0.78
        master.connect(context.destination)
        if (paused) void context.suspend().catch(() => {})
        for (const name of downloads.keys()) decode(context, name)
      }
      if (!paused && context.state !== 'running') void context.resume().catch(() => {})
    },
    /** 暂停会冻结音效的播放进度。 */
    setPaused(next: boolean) {
      if (paused === next) return
      paused = next
      if (!context) return
      const operation = paused ? context.suspend() : context.resume()
      void operation.catch(() => {})
    },
    /** 返回切换后的静音状态。 */
    toggleMute() {
      muted = !muted
      updateMute()
      return muted
    },
    /** 调节持续音。声音淡出后保留播放位置，便于下一次平滑淡入。 */
    setLoop(name: string, volume: number) {
      if (!context || !master || paused) return
      let loop = loops.get(name)
      if (!loop) {
        const buffer = buffers.get(name)
        if (!buffer || volume <= 0) return
        const source = context.createBufferSource()
        const gain = context.createGain()
        gain.gain.value = 0
        source.buffer = buffer
        source.loop = true
        source.connect(gain).connect(master)
        source.start()
        loop = { gain, volume: 0 }
        loops.set(name, loop)
      }
      if (volume !== 0 && Math.abs(loop.volume - volume) < 0.009) return
      if (volume === loop.volume) return
      loop.volume = volume
      loop.gain.gain.setTargetAtTime(volume, context.currentTime, name === 'night' ? .42 : .18)
    },
    /** 只在模拟确认动作生效后播放对应声音。 */
    playAction(action: CabinAction) {
      const sound = ACTION_SOUND[action]
      if (sound) play(...sound)
    },
    /** 每走出一步播放一个脚步声，靠在墙上时不会原地踏步。 */
    step(distance: number) {
      footDistance += distance
      if (footDistance < 0.65) return
      footDistance -= 0.65
      play(alternate ? 'step2' : 'step', 0.23)
      alternate = !alternate
    },
  }
}
