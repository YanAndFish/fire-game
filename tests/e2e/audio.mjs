/** 记录浏览器实际解码的文件和启动播放的音源。 */
export async function observeAudio(page) {
  await page.addInitScript(() => {
    const downloads = new WeakMap()
    const buffers = new WeakMap()
    const files = []
    const starts = []
    const destinations = new WeakMap()
    const outputs = new Map()
    let analyser
    const arrayBuffer = Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer = async function () {
      const bytes = await arrayBuffer.call(this)
      if (this.url) downloads.set(bytes, new URL(this.url).pathname.split('/').at(-1))
      return bytes
    }

    const decodeAudioData = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (bytes, ...args) {
      const buffer = await decodeAudioData.call(this, bytes, ...args)
      const filename = downloads.get(bytes)
      files.push(filename)
      buffers.set(buffer, filename)
      return buffer
    }

    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      starts.push(buffers.get(this.buffer))
    }

    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (...args) {
      if (this instanceof GainNode) destinations.set(this, args[0])
      if (this instanceof AudioBufferSourceNode) outputs.set(buffers.get(this.buffer), args[0])
      if (!analyser && args[0] === this.context.destination) {
        analyser = this.context.createAnalyser()
        connect.call(this, analyser)
      }
      return connect.apply(this, args)
    }

    window.readTestAudio = () => {
      if (!analyser) return { files, starts }
      const samples = new Float32Array(analyser.fftSize)
      analyser.getFloatTimeDomainData(samples)
      return {
        files,
        starts,
        state: analyser.context.state,
        volumes: Object.fromEntries([...outputs].map(([name, node]) => [name, destinations.get(node)?.gain.value])),
        musicGain: outputs.get('night.mp3')?.gain.value * destinations.get(outputs.get('night.mp3'))?.gain.value,
        amplitude: Math.sqrt(samples.reduce((sum, sample) => sum + sample ** 2, 0) / samples.length),
      }
    }
  })
}
