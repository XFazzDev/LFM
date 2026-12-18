import { matchesMask, type Program } from './program'
import type { Simulation } from './engine'
import { WIDTH, HEIGHT, clamp } from './model'

export type Phase = 'Trigger' | 'Break' | 'Action' | 'Speed A' | 'Speed B' | 'Stop'
const order: Phase[] = ['Trigger', 'Break', 'Action', 'Speed A', 'Speed B', 'Stop']

// Consume one fixed simulation tick. Carry remaining time across short or zero-length phases.
export function runIndex(sim: Simulation, program: Program, signals: boolean[], dt: number) {
  let remain = dt * 1000
  sim.status = sim.running ? 'Berjalan' : 'Jeda'
  if (sim.index > program.stop) sim.phase = 'Stop'
  for (let transitions = 0; transitions < 12; transitions++) {
    const row = program.rows[sim.index]
    const phase = sim.phase
    if (phase === 'Stop') {
      sim.status = 'Selesai'
      sim.running = false
      return
    }
    if (phase === 'Trigger') {
      if (row.trigger !== 'Motion' && !matchesMask(row, signals)) {
        drive(sim, signals, sim.speed, remain)
        sim.elapsed += remain / 1000
        return
      }
      sim.fan = row.fan
      sim.gripper = row.gripper
      sim.inverted = row.line === 'WHITE'
      sim.follow = row.follow
      sim.phase = 'Break'
      sim.phaseMs = 0
      if (row.action === 'JUMP TO') {
        sim.index = row.jump
        sim.phase = 'Trigger'
        sim.elapsed += remain / 1000
        return
      }
      continue
    }
    const duration = { Break: row.brake, Action: row.delay, 'Speed A': row.timerA, 'Speed B': row.timerB }[
      phase
    ]
    const span = Math.min(remain, Math.max(0, duration - sim.phaseMs))
    if (span > 0) {
      if (phase === 'Action') {
        const turning = row.action.startsWith('Turn')
        const left =
          row.left || (!row.right ? (turning ? (row.action === 'Turn LEFT' ? -80 : 80) : sim.speed) : 0)
        const right = row.right || (!row.left ? (turning ? -left : sim.speed) : 0)
        const reverse = row.action === 'BACKWARD' ? -1 : 1
        if (row.action !== 'PAUSE') {
          sim.pose.heading = (sim.pose.heading + ((right - left) * -span) / 500 + 360) % 360
          move(sim, ((left + right) * reverse * span) / 2000)
        }
      }
      if (phase === 'Speed A' || phase === 'Speed B') {
        sim.speed = phase === 'Speed A' ? row.speedA : row.speedB
        drive(sim, signals, sim.speed, span)
      }
      sim.elapsed += span / 1000
      sim.phaseMs += span
      remain -= span
      if (sim.status === 'Di luar lintasan') return
    }
    if (sim.phaseMs + 1e-8 < duration) return
    sim.phaseMs = 0
    sim.phase = order[order.indexOf(phase) + 1]
    if (sim.phase === 'Stop' && sim.index < program.stop) {
      sim.index++
      sim.phase = 'Trigger'
      return
    }
  }
}
function move(sim: Simulation, distance: number) {
  const angle = (sim.pose.heading * Math.PI) / 180
  sim.pose.x += Math.cos(angle) * distance
  sim.pose.y += Math.sin(angle) * distance
  if (sim.pose.x < 0 || sim.pose.x >= WIDTH || sim.pose.y < 0 || sim.pose.y >= HEIGHT) {
    sim.pose.x = clamp(sim.pose.x, 0, WIDTH - 1)
    sim.pose.y = clamp(sim.pose.y, 0, HEIGHT - 1)
    sim.running = false
    sim.status = 'Di luar lintasan'
  }
}
export function drive(sim: Simulation, signals: boolean[], speed: number, ms: number) {
  const hits = signals.flatMap((on, i) => (on !== sim.inverted ? [i - 6.5] : []))
  const offset =
    sim.follow === 'LEFT'
      ? hits[0]
      : sim.follow === 'RIGHT'
        ? hits.at(-1)
        : hits.reduce((v, x) => v + x, 0) / hits.length
  const distance = (speed * ms) / 1000
  if (!hits.length) sim.status = 'Garis hilang'
  else {
    const error = (offset ?? 0) * sim.spacing + sim.center
    sim.pose.heading =
      (sim.pose.heading +
        (distance * 360 * error) / (Math.PI * (Math.max(sim.forward, 10) ** 2 + error ** 2)) +
        360) %
      360
  }
  move(sim, distance)
}
