import { screen, home, type Nav } from './lcd'
import { freshMotion } from './hardware'
import { create } from 'zustand'
import { advance, initial, sense, type Sensor, type Simulation, type Surface } from './engine'
import { useLibrary, type Track } from './model'

export const bindings: Record<string, string[]> = {
  UPL: ['ArrowUp'],
  DWNL: ['ArrowDown'],
  OKL: ['Enter'],
  UPR: ['+', '=', 'ArrowRight'],
  DWNR: ['-', 'ArrowLeft'],
  OKR: ['Backspace', 'Escape'],
}
export const keys = Object.keys(bindings)
export type Runtime = {
  sim: Simulation
  sensors: Sensor[]
  origin: string
  nav: Nav
  pressed: string
}
export const useRobot = create<Runtime>(() => ({
  sim: initial(useLibrary.getState().tracks[0]),
  sensors: [],
  origin: 'start',
  nav: home(),
  pressed: '',
}))

export function controller(track: Track, surface: Surface | null) {
  const read = useRobot.getState
  const update = useRobot.setState
  function publish(sim: Simulation) {
    update({ sim, sensors: surface ? sense(sim, track, surface) : [] })
  }
  function reset(origin = read().origin) {
    const sim = initial(track, origin, surface)
    update({ origin: sim.checkpoint })
    publish(sim)
  }
  function toggle() {
    if (!surface) return
    if (read().sim.phase === 'Stop' || ['Selesai', 'Test Done'].includes(read().sim.status)) reset()
    const sim = read().sim
    publish({ ...sim, running: !sim.running, status: sim.running ? 'Jeda' : 'Berjalan' })
  }
  function tick(seconds: number, single = false) {
    if (!surface) return
    let sim = read().sim
    if (single && (sim.phase === 'Stop' || sim.status === 'Selesai' || sim.status === 'Test Done')) return
    if (single) sim = { ...sim, running: false }
    const total = sim.remainder + seconds * 1000
    const count = Math.floor(total + 1e-8)
    sim = { ...sim, remainder: total - count }
    for (let i = 0; i < count; i++) {
      sim = advance(sim, surface, track, 0.001)
      if (
        sim.phase === 'Stop' ||
        (!single && !sim.running) ||
        ['Berhenti', 'Selesai', 'Test Done'].includes(sim.status)
      )
        break
    }
    if (sim.elapsed > 0 && !sim.motorTest) {
      const last = sim.trail.at(-1)
      if (!last || Math.hypot(last.x - sim.pose.x, last.y - sim.pose.y) > 1)
        sim.trail = [...sim.trail.slice(-1600), { ...sim.pose, phase: sim.phase }]
    }
    publish(sim)
  }
  function press(key: string, held = false) {
    const state = read(),
      sim = state.sim
    update({ pressed: key })
    if (sim.running && (key === 'OKR' || key === 'OKL')) {
      publish({
        ...sim,
        running: false,
        motorTest: false,
        status: sim.motorTest ? 'Test Stopped' : 'Dihentikan',
        phase: 'Stop',
        wheelL: 0,
        wheelR: 0,
      })
      return
    }
    if (sim.running) return
    if (state.nav.page === 'Home' && key === 'OKR' && held) {
      toggle()
      return
    }
    const result = screen(track, state, key, held)
    update({ nav: result.nav })
    if (result.origin) reset(result.origin)
    if (result.command === 'motor')
      publish({
        ...sim,
        ...freshMotion(),
        motorTest: true,
        running: true,
        elapsed: 0,
        status: 'Motor Testing',
        phase: 'Trigger',
      })
    if (result.command === 'resetEnc')
      publish({
        ...sim,
        encL: 0,
        encR: 0,
        odo: 0,
        angle: 0,
        phaseL: sim.phaseL - sim.encL,
        phaseR: sim.phaseR - sim.encR,
      })
    if (result.command === 'beep' && track.hardware.buzzer && window.AudioContext) {
      const context = new AudioContext()
      const tone = context.createOscillator(),
        gain = context.createGain()
      tone.frequency.value = 1400
      gain.gain.value = 0.04
      tone.connect(gain)
      gain.connect(context.destination)
      tone.onended = () => void context.close()
      tone.start()
      tone.stop(context.currentTime + 0.12)
    }
    return result.command
  }
  return { publish, reset, toggle, tick, press }
}
