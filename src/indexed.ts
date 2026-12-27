import { pidTick } from './pid'
import { paperMargin } from './technowars'
import { mirror, matchesMask, type Instruction } from './program'
import { gains, odometry } from './hardware'
import type { Simulation, Surface } from './engine'
import { WIDTH, HEIGHT, clamp, type Track } from './model'

export type Phase = 'Trigger' | 'Brake' | 'Action' | 'Cari garis' | 'Speed A' | 'Speed B' | 'Stop'
function finish(s: Simulation, status = 'Selesai') {
  s.running = false
  s.phase = 'Stop'
  s.status = status
  s.wheelL = s.wheelR = 0
}

// Distances are in mm. Positive yaw is clockwise in canvas coordinates.
function wheels(s: Simulation, t: Track, left: number, right: number, action = false) {
  const h = t.hardware
  const speed =
    action && h.rpm
      ? ((h.multiplier / 10) * 38 * Math.PI) / 60
      : (h.mode === 'PID' ? 15.8 : 13.9) - Math.max(0, (left + right) / 2 - 90) * 0.023
  const response = action && h.rpm ? 0.25 : h.mode === 'PID' ? 0.012 : 0.08
  s.wheelL += (clamp(left, -255, 255) * speed - s.wheelL) * response
  s.wheelR += (clamp(right, -255, 255) * speed - s.wheelR) * response
  const dl = s.wheelL / 1000,
    dr = s.wheelR / 1000
  odometry(s, h, dl, dr)
  if (s.motorTest) return
  const yaw = (dl - dr) / 168
  const a = (s.pose.heading * Math.PI) / 180 + yaw / 2
  const ds = (dl + dr) / (2 * t.mmPerPx)
  s.pose.x += ds * Math.cos(a)
  s.pose.y += ds * Math.sin(a)
  s.pose.heading = (s.pose.heading + (yaw * 180) / Math.PI + 360) % 360
  const width = t.id === 'technowars' ? WIDTH * 0.475 - 2 * paperMargin : WIDTH
  const height = t.lane ? (WIDTH * 2.5) / 6 : t.id === 'technowars' ? HEIGHT - 2 * paperMargin : HEIGHT
  if (Math.abs(s.pose.x - WIDTH / 2) > width / 2 || Math.abs(s.pose.y - HEIGHT / 2) > height / 2)
    finish(s, 'Keluar dari lintasan')
}

export function motorTest(s: Simulation, t: Track) {
  const h = t.hardware
  const speed = h.testSpeed * (s.elapsed < h.testSeconds ? 1 : -1)
  const l = h.testMode === 'LFT-RGT' ? -speed : speed
  wheels(s, t, l, h.testMode === 'FWD-BWD' ? l : -l, true)
  s.elapsed += 0.001
  if (s.elapsed >= 2 * h.testSeconds - 1e-9) {
    s.motorTest = false
    s.running = false
    s.status = 'Test Done'
    s.wheelL = s.wheelR = 0
  }
}

export function drive(s: Simulation, t: Track, signals: boolean[], speed: number, slot: number) {
  const h = t.hardware,
    p = h.profiles[slot - 1]
  const { dt, min, max } = p
  const hits = signals.flatMap((on, i) => (on !== s.inverted ? [i - 6.5] : []))
  const legacy = h.chios === 6
  // Chios 6 counts lost line on controller updates, not on every millisecond.
  if (!legacy || s.period >= p.pidDt) s.lostMs = hits.length ? 0 : s.lostMs + 1
  if (h.lost && s.lostMs >= h.lost) {
    finish(s, 'LOST LINE')
    return
  }
  const step = { Off: 0, Slow: 1, Medium: 2, Fast: 3 }[h.throttle]
  const start = Math.max(60, Math.floor(speed * 0.75))
  const v =
    s.phase === 'Speed A' && step ? Math.min(speed, start + step * Math.floor((s.phaseMs + 1) / 2)) : speed
  if (h.mode === 'PID') {
    pidTick(s, p, hits, s.follow, v, legacy)
    wheels(s, t, s.pidLeft, s.pidRight)
    return
  }
  if (!s.following || ++s.period >= dt) {
    const raw = hits.length
      ? s.follow === 'LEFT'
        ? hits[0]
        : s.follow === 'RIGHT'
          ? hits[hits.length - 1]
          : hits.reduce((a, b) => a + b, 0) / hits.length
      : s.error
    const filter = p.filter
    const error = s.following && filter ? s.error + ((raw - s.error) * dt) / (dt + filter) : raw
    const rate = s.following ? ((error - s.error) * 2) / dt : 0
    s.integral = clamp(s.integral + (error * dt) / 1000, -10, 10)
    const g = gains(p)
    s.correction = g.k * error + g.d * rate + g.ki * s.integral
    s.error = error
    s.period = 0
    s.following = true
  }
  wheels(s, t, clamp(v + s.correction, min, max), clamp(v - s.correction, min, max))
}
function begin(s: Simulation, phase: Phase) {
  s.phase = phase
  s.phaseMs = 0
  s.phaseL = s.encL
  s.phaseR = s.encR
  if (phase === 'Brake') {
    s.lostMs = s.matchMs = s.integral = s.correction = 0
    s.maskShift = s.pidLeft = s.pidRight = s.error = s.period = 0
    s.following = false
  }
}
function progress(s: Simulation, t: Track, unit: string) {
  const l = Math.round(s.encL) - Math.round(s.phaseL),
    r = Math.round(s.encR) - Math.round(s.phaseR)
  const mm = (Math.PI * t.hardware.diameter) / t.hardware.ppr
  switch (unit) {
    case 'degree':
      return (Math.abs(l - r) * mm * 180) / (Math.PI * t.hardware.base)
    case 'cm':
      return (Math.abs(l + r) * mm) / 20
    case 'encL':
      return Math.abs(l) * mm
    case 'encR':
      return Math.abs(r) * mm
    default:
      return s.phaseMs / (s.phase.startsWith('Speed') ? 2 : 1)
  }
}
function auxiliary(s: Simulation, t: Track, surface: Surface, left: boolean) {
  // Approximate A15/A0 with grayscale samples one pitch outside the 14 digital sensors.
  const a = (s.pose.heading * Math.PI) / 180,
    c = Math.cos(a),
    sn = Math.sin(a)
  const offset = (left ? -7.5 : 7.5) * s.spacing + s.center
  const forward = t.sensorConfig.curved ? s.forward * 0.727 : s.forward
  const x = Math.round(s.pose.x + forward * c - offset * sn)
  const y = Math.round(s.pose.y + forward * sn + offset * c)
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return 0
  return Math.round(((255 - surface.gray[y * WIDTH + x]) * 4095) / 255)
}
export function seesLine(row: Instruction, signals: boolean[], inverted: boolean, legacy = false) {
  // S14 is the most significant bit. Ignore the trailing side while turning.
  const mask =
    row.left < row.right
      ? legacy
        ? 0x3ff0
        : 0x1ff0
      : row.left > row.right
        ? legacy
          ? 0x3ff
          : 0x3fe
        : 0x3fff
  return signals.some((hit, i) => hit !== inverted && (mask & (1 << (13 - i))) !== 0)
}
function triggered(s: Simulation, row: Instruction, signals: boolean[], t: Track, surface: Surface) {
  if (row.trigger === 'Motion') return true
  const hits = signals.map((b) => b !== s.inverted)
  const adc = row.trigger === 'If Line Sensor' ? 0 : auxiliary(s, t, surface, row.trigger.startsWith('A15'))
  const yes =
    row.trigger === 'If Line Sensor'
      ? matchesMask(row, hits)
      : row.trigger.endsWith('<')
        ? adc < row.threshold
        : adc > row.threshold
  s.matchMs = yes ? s.matchMs + 1 : 0
  return s.matchMs >= 3
}
function advanceRow(s: Simulation) {
  s.pendingCP = ''
  s.index++
  s.direct = false
  s.matchMs = 0
  begin(s, 'Trigger')
}

// Each call advances at most 1 ms. Zero-duration transitions consume no clock time.
export function runIndex(s: Simulation, t: Track, signals: boolean[], surface: Surface) {
  s.status = s.running ? 'Berjalan' : 'Jeda'
  if (s.elapsed >= s.fanUntil) s.fan = 0
  let spent = false
  for (let i = 0; i < 1024; i++) {
    const program = t.plans[s.activePlan]?.program
    if (!program) return finish(s, 'Plan tidak tersedia')
    if (!s.pendingCP && s.index > program.stop) return finish(s)
    const source = s.pendingCP ? program.cpActions[s.pendingCP] : program.rows[s.index]
    if (!source) return finish(s, 'Indeks tidak tersedia')
    const row = program.inverse ? mirror(source) : source
    const stop = s.index === program.stop && !s.pendingCP
    const phase = s.phase
    // Sample the pose after the last motor tick before reacquiring the line.
    if (spent && phase === 'Cari garis') return
    s.follow = row.follow
    if (phase === 'Stop') return
    if (phase === 'Trigger') {
      if (spent) return
      if (s.direct || triggered(s, row, signals, t, surface)) {
        s.direct = false
        if (row.action === 'JUMP TO') {
          if (row.jumpPlan) s.activePlan = t.plans.findIndex((p) => p.number === row.jumpPlan && p.program)
          if (s.activePlan < 0) {
            s.activePlan = t.selectedPlan
            return finish(s, 'Plan tujuan tidak tersedia')
          }
          s.index = row.jump
          s.direct = true
          s.pendingCP = ''
          continue
        }
        s.inverted = row.line === 'WHITE'
        s.cal = row.cal
        begin(s, 'Brake')
        continue
      }
    } else if (phase === 'Brake' && s.phaseMs >= row.brake) {
      begin(s, 'Action')
      continue
    } else if (phase === 'Action' && progress(s, t, row.delayUnit) >= row.delay) {
      const continuous = !row.timerA && !row.timerB && program.rows[s.index + 1]?.trigger === 'Motion'
      const search =
        row.delay > 0 && !continuous && row.left !== 0 && row.right !== 0 && row.action !== 'PAUSE'
      if (!search || (stop && program.stopPhase === 'Action')) s.lastIndex = s.index
      s.gripper = row.gripper
      if (row.fan) {
        s.fan = row.fan
        s.fanUntil = s.elapsed + row.fan
      }
      if (stop && program.stopPhase === 'Action') return finish(s)
      begin(s, search ? 'Cari garis' : 'Speed A')
      continue
    } else if (phase === 'Cari garis' && seesLine(row, signals, s.inverted, t.hardware.chios === 6)) {
      s.lastIndex = s.index
      begin(s, 'Speed A')
      continue
    } else if (phase === 'Speed A' && progress(s, t, row.unitA) >= row.timerA) {
      if (stop && program.stopPhase === 'Speed A') return finish(s)
      if (t.hardware.mode === 'PID' && row.timerB) {
        s.maskShift = s.integral = s.correction = s.error = s.period = s.lostMs = 0
      }
      begin(s, 'Speed B')
      continue
    } else if (phase === 'Speed B') {
      if (progress(s, t, row.unitB) >= row.timerB) {
        if (stop) return finish(s)
        advanceRow(s)
        continue
      }
      if (
        !spent &&
        !stop &&
        row.modeB === 'FREE' &&
        program.rows[s.index + 1] &&
        triggered(s, program.rows[s.index + 1], signals, t, surface)
      ) {
        advanceRow(s)
        s.direct = true
        continue
      }
    }
    if (spent) return
    if (phase === 'Brake') {
      const reverse = -(program.defaultSpeed ?? 80)
      wheels(s, t, reverse, reverse, true)
    } else if (phase === 'Action' || phase === 'Cari garis') {
      const factor = phase === 'Cari garis' ? 0.8 : 1
      if (row.action === 'PAUSE') wheels(s, t, 0, 0, true)
      else wheels(s, t, Math.trunc(row.left * factor), Math.trunc(row.right * factor), true)
      if (s.phaseMs >= 10000 && phase === 'Cari garis') return finish(s, 'Garis tidak ditemukan')
      if (s.phaseMs >= 30000 && phase === 'Action' && row.delayUnit !== 'ms')
        return finish(s, 'Encoder timeout')
    } else {
      s.speed =
        phase === 'Speed A' ? row.speedA : phase === 'Speed B' ? row.speedB : (program.defaultSpeed ?? 80)
      drive(s, t, signals, s.speed, row.slot)
      if (
        phase !== 'Trigger' &&
        s.phaseMs >= 30000 &&
        s.speed === 0 &&
        (phase === 'Speed A' ? row.unitA : row.unitB) !== 'ms'
      )
        return finish(s, 'Encoder timeout')
    }
    s.elapsed += 0.001
    s.phaseMs++
    spent = true
    if ((s.phase as Phase) === 'Stop') return
  }
  finish(s, 'Loop JUMP')
}
