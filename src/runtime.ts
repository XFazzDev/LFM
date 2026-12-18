import { create } from 'zustand'
import { advance, initial, sample, type Sensor, type Simulation, type Surface } from './engine'
import { clamp, useLibrary, markers, type Track } from './model'

export const bindings: Record<string, string[]> = {
  UPL: ['ArrowUp'],
  DWNL: ['ArrowDown'],
  OKL: ['Enter'],
  UPR: ['+', '=', 'ArrowRight'],
  DWNR: ['-', 'ArrowLeft'],
  OKR: ['Backspace', 'Escape'],
}
export const keys = Object.keys(bindings)
type Runtime = {
  sim: Simulation
  sensors: Sensor[]
  origin: string
  cursor: number
  menu: boolean
  detail: number | null
  pressed: string
}
export const useRobot = create<Runtime>(() => ({
  sim: initial(useLibrary.getState().tracks[0]),
  sensors: [],
  origin: 'start',
  cursor: 0,
  menu: false,
  detail: null,
  pressed: '',
}))

export function controller(track: Track, surface: Surface | null) {
  const read = useRobot.getState
  const update = useRobot.setState
  function publish(sim: Simulation) {
    update({ sim, sensors: surface ? sample(surface, sim.pose, track.sensorConfig) : [] })
  }
  function reset(origin = read().origin) {
    const sim = initial(track, origin, surface)
    update({ origin: sim.checkpoint })
    publish(sim)
  }
  function toggle() {
    if (!surface) return
    if (['Selesai', 'Di luar lintasan'].includes(read().sim.status)) reset()
    const sim = read().sim
    publish({ ...sim, running: !sim.running, status: sim.running ? 'Jeda' : 'Berjalan' })
  }
  function tick(seconds: number, single = false) {
    if (!surface) return
    let sim = read().sim
    if (single && sim.status === 'Selesai') return
    if (single) sim = { ...sim, running: false }
    const count = Math.ceil(seconds * 120)
    for (let i = 0; i < count; i++) {
      sim = advance(sim, surface, track, seconds / count)
      if ((!single && !sim.running) || ['Berhenti', 'Selesai', 'Di luar lintasan'].includes(sim.status)) break
    }
    publish(sim)
  }
  function press(key: string, held = false) {
    const { sim, cursor, menu, detail } = read()
    const plan = track.plans[track.selectedPlan]
    const program = plan.program
    if (detail !== null) {
      if (key === 'OKR' || key === 'OKL') update({ detail: null })
      else
        update({
          detail: clamp(
            detail + (['UPR', 'DWNL'].includes(key) ? 1 : -1),
            0,
            (program?.rows ?? plan.steps).length - 1,
          ),
        })
      return
    }
    if (held && !menu) {
      if (key === 'OKR') {
        toggle()
        return
      }
      if (key === 'OKL' && cursor === 0) {
        if (program || plan.steps.length) update({ detail: 0 })
        return
      }
    }
    const count = menu ? 6 : 5
    update({ pressed: key })
    if (key === 'OKR') {
      update({ menu: !menu, cursor: 0 })
      return
    }
    if (!menu && program && key === 'DWNL' && cursor === 0) {
      update({ detail: 0 })
      return
    }
    if (key === 'UPL' || key === 'DWNL') {
      update({ cursor: (cursor + (key === 'UPL' ? -1 : 1) + count) % count })
      return
    }
    if (menu) {
      if (key === 'OKL') {
        if (cursor === 1) toggle()
        if (cursor === 2) reset()
        update({ cursor: 0, menu: false })
        if (cursor === 3) return 'calibrate'
        if (cursor === 4) return 'sensor'
        if (cursor === 5) return 'plan'
      } else update({ cursor: (cursor + (key === 'UPR' ? 1 : -1) + count) % count })
      return
    }
    if (key === 'OKL') {
      if (cursor === 3) update({ menu: true, cursor: 0 })
      else update({ cursor: (cursor + 1) % count })
      return
    }
    const delta = key === 'UPR' ? 1 : -1
    if (cursor === 0) {
      const selectedPlan = (track.selectedPlan + delta + track.plans.length) % track.plans.length
      useLibrary.getState().save({ ...track, selectedPlan })
    } else if (cursor === 1) {
      if (program) {
        const plans = track.plans.map((p) =>
          p === plan ? { ...p, program: { ...program, stop: clamp(program.stop + delta, 0, 150) } } : p,
        )
        useLibrary.getState().save({ ...track, plans })
        return
      }
      const plans = structuredClone(track.plans)
      const stop = plans[track.selectedPlan].steps.find((s) => s.action === 'Stop')
      if (stop) {
        stop.index = clamp(stop.index + delta, 0, 999)
        useLibrary.getState().save({ ...track, plans })
      } else update({ cursor: 2 })
    } else if (cursor === 2) {
      const choices = markers(track).filter((p) => p.id !== 'finish')
      const index = choices.findIndex((p) => p.id === read().origin)
      reset(choices[(index + delta + choices.length) % choices.length].id)
    } else if (cursor === 3) update({ menu: true, cursor: 0 })
    else publish({ ...sim, speed: clamp(sim.speed + delta * 5, 1, 250) })
  }
  return { publish, reset, toggle, tick, press }
}
