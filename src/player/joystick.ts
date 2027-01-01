/** 把摇杆位移换算成移动速度。中心留出拇指抖动范围，外圈限制在步行速度。 */
export function stickMotion(x: number, y: number, radius: number) {
  const distance = Math.hypot(x, y)
  const reach = Math.min(1, distance / radius)
  const speed = Math.max(0, (reach - .12) / .88)
  const scale = distance ? speed / distance : 0
  return { sideways: x * scale, forward: -y * scale }
}

/** 摇杆只跟随按下它的手指，另一根手指可以同时环顾或操作物品。 */
export function createJoystick(element: HTMLElement, gesture: () => void, signal: AbortSignal) {
  const knob = element.querySelector('span')!
  let pointer: number | null = null
  let centerX = 0
  let centerY = 0
  let radius = 1
  let motion = stickMotion(0, 0, radius)

  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return
    const x = event.clientX - centerX
    const y = event.clientY - centerY
    motion = stickMotion(x, y, radius)
    knob.style.transform = `translate(${motion.sideways * radius}px, ${-motion.forward * radius}px)`
  }

  function reset() {
    if (pointer === null) return
    pointer = null
    motion = stickMotion(0, 0, radius)
    element.classList.remove('active')
    knob.style.removeProperty('transform')
  }

  element.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0) return
    const bounds = element.getBoundingClientRect()
    if (!bounds.width) return
    gesture()
    centerX = bounds.left + bounds.width / 2
    centerY = bounds.top + bounds.height / 2
    radius = (bounds.width - knob.offsetWidth) / 2
    pointer = event.pointerId
    element.setPointerCapture(pointer)
    element.classList.add('active')
    move(event)
  }, { signal })
  element.addEventListener('pointermove', move, { signal })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    element.addEventListener(type, event => {
      if (event.pointerId === pointer) reset()
    }, { signal })
  }
  window.addEventListener('resize', reset, { signal })
  return { get motion() { return motion }, reset }
}
