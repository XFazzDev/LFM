import { z } from 'zod'

const n = (min: number, max: number) => z.number().int().min(min).max(max)
const tuning = z.object({
  qPos: n(1, 99999),
  qRate: n(0, 99999),
  qInt: n(0, 99999),
  effort: n(1, 9999),
  filter: n(0, 200),
  kp: n(0, 255),
  ki: n(-99, 99),
  kd: n(0, 255),
  dt: n(1, 1000),
  pidDt: n(1, 1000).optional(),
  pidMin: n(-255, 0).optional(),
  pidMax: n(0, 255).optional(),
  max: n(0, 255),
  min: n(-255, 0),
})
export function separatePID(p: z.infer<typeof tuning>) {
  return { ...p, pidDt: p.pidDt ?? p.dt, pidMin: p.pidMin ?? p.min, pidMax: p.pidMax ?? p.max }
}
const bank = z.array(tuning.transform(separatePID)).length(5)
export const hardwareSchema = z.object({
  chios: z.literal(6).optional(),
  alternateProfiles: bank.optional(),
  previousMode: z.enum(['PID', 'LQR']).optional(),
  mode: z.enum(['PID', 'LQR']).default('LQR'),
  ppr: n(1, 9999).default(192),
  diameter: n(1, 500).default(38),
  base: n(1, 1000).default(168),
  invertL: z.boolean().default(false),
  invertR: z.boolean().default(false),
  lost: n(0, 5000).default(300),
  rpm: z.boolean().default(true),
  multiplier: n(1, 50).default(11),
  throttle: z.enum(['Off', 'Slow', 'Medium', 'Fast']).default('Medium'),
  name: z.string().min(1).max(30).default('ULTIMATE 5 MAX'),
  buzzer: z.boolean().default(true),
  display: z.enum(['Expert', 'Normal']).default('Expert'),
  testSpeed: n(1, 255).default(50),
  testSeconds: n(1, 10).default(1),
  testMode: z.enum(['FWD-BWD', 'RGT-LFT', 'LFT-RGT']).default('FWD-BWD'),
  calibration: z.array(n(0, 255)).length(5).default([128, 128, 128, 128, 128]),
  profiles: bank.default(() =>
    [122, 276, 490, 766, 1322].map((qPos, i) => ({
      qPos,
      qRate: [740, 3135, 7150, 12785, 20020][i],
      qInt: 0,
      effort: 10,
      filter: 0,
      kp: [4, 6, 8, 10, 13][i],
      ki: [4, 6, 10, 16, 18][i],
      kd: [10, 20, 30, 40, 50][i],
      pidDt: 2,
      pidMax: i ? 255 : 230,
      pidMin: -[100, 150, 170, 200, 255][i],
      dt: 2,
      max: i ? 255 : 230,
      min: -[100, 150, 170, 200, 255][i],
    })),
  ),
})
export type Hardware = z.infer<typeof hardwareSchema>
export type Profile = Hardware['profiles'][number]
// Chios 6.4.7 initializes five records in Ki, Kp, Kd, max, |min|, dT order.
export function factoryProfiles(version = 8) {
  const profiles = hardwareSchema.parse({}).profiles
  if (version !== 6) return profiles
  return [
    [0, 6, 20, 250, 50, 1],
    [0, 8, 10, 230, 100, 2],
    [20, 8, 10, 250, 250, 2],
    [35, 9, 15, 255, 255, 3],
    [40, 10, 20, 255, 255, 3],
  ].map(([ki, kp, kd, pidMax, min, pidDt], i) => ({
    ...profiles[i],
    ki,
    kp,
    kd,
    pidMax,
    pidMin: -min,
    pidDt,
  }))
}
export function switchChios(h: Hardware, version: 6 | 8): Hardware {
  if ((h.chios ?? 8) === version) return h
  return {
    ...h,
    chios: version === 6 ? 6 : undefined,
    mode: version === 6 ? 'PID' : (h.previousMode ?? 'LQR'),
    previousMode: version === 6 ? h.mode : undefined,
    alternateProfiles: h.profiles,
    profiles: h.alternateProfiles ?? factoryProfiles(version),
  }
}
// Continuous LQR for the normalized double integrator, optionally augmented
// by the integral state. Solve the positive stabilizing Riccati root.
export function gains(p: Profile) {
  const ki = Math.sqrt(p.qInt / p.effort)
  let k = Math.sqrt(p.qPos / p.effort)
  let d = Math.sqrt(p.qRate / p.effort + 2 * k)
  if (ki > 0) {
    d = Math.max(d, 1)
    for (let i = 0; i < 18; i++) {
      k = Math.sqrt(p.qPos / p.effort + 2 * ki * d)
      d = Math.sqrt(p.qRate / p.effort + 2 * k)
    }
  }
  return { k, d, ki }
}
export function freshMotion() {
  return {
    wheelL: 0,
    wheelR: 0,
    encL: 0,
    encR: 0,
    odo: 0,
    angle: 0,
    phaseL: 0,
    phaseR: 0,
    lostMs: 0,
    matchMs: 0,
    error: 0,
    integral: 0,
    correction: 0,
    period: 0,
    maskShift: 0,
    pidLeft: 0,
    pidRight: 0,
    following: false,
    remainder: 0,
    fanUntil: 0,
    motorTest: false,
    trail: [] as { x: number; y: number; phase: string }[],
  }
}
export type Motion = ReturnType<typeof freshMotion>
export function odometry(m: Motion, h: Hardware, left: number, right: number) {
  const pulses = 192 / (38 * Math.PI)
  m.encL += left * pulses * (h.invertL ? -1 : 1)
  m.encR += right * pulses * (h.invertR ? -1 : 1)
  const scale = (Math.PI * h.diameter) / h.ppr
  m.odo = ((Math.round(m.encL) + Math.round(m.encR)) * scale) / 2
  m.angle = ((Math.round(m.encL) - Math.round(m.encR)) * scale * 180) / (Math.PI * h.base)
}
