import type { Motion, Profile } from './hardware'

// Sensor coordinates in half-pitches. Positive error means the line is on the left.
// Center tracking prioritizes the nearest hit instead of averaging separate branches.
export function lineError(hits: number[], follow: string, last: number, legacy = false) {
  if (!hits.length) return last
  const centered = hits.includes(-0.5) && hits.includes(0.5)
  if (follow === 'CENTER') {
    if (centered) return 0
    const near = hits.reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b))
    if (legacy) return -Math.sign(near) * [1, 2, 3, 4, 6, 8, 11][Math.abs(near) - 0.5]
    return Math.abs(near) === 6.5 ? -16 * Math.sign(near) : -2 * near
  }
  const edge = follow === 'LEFT' ? hits[0] : hits[hits.length - 1]
  if (Math.abs(edge) === 0.5 && centered) return 0
  const distance = 2 * Math.abs(edge)
  return -Math.sign(edge) * (distance === 13 ? 13 : Math.max(1, distance - 1))
}

// One 1 ms simulation tick. Hold both commands between controller updates.
// The PID timing and steering model are calibrated against simulator traces.
export function pidTick(
  s: Motion,
  p: Profile,
  hits: number[],
  follow: string,
  speed: number,
  legacy = false,
) {
  if (++s.period <= p.pidDt) return
  const seconds = s.period / 1000
  s.period = 0
  // Follow a branch by excluding the opposite bank after an outer hit.
  const side = follow === 'LEFT' ? -1 : follow === 'RIGHT' ? 1 : 0
  if (!side) s.maskShift = 0
  const visible = side && s.maskShift ? hits.filter((x) => 6.5 + side * x >= s.maskShift) : hits
  let e = lineError(visible, follow, s.error, legacy)
  if (side) {
    if (visible.length) {
      const outward = side * (side < 0 ? visible[0] : visible[visible.length - 1])
      s.maskShift = outward >= 2.5 ? outward + 4.5 : 0
    } else if (Math.abs(e) < 8) {
      e = side * 13
      s.maskShift = 0
    }
  }
  const centered = visible.some((x) => Math.abs(x) === 0.5)
  s.integral = centered ? 0 : s.integral + e * seconds
  if (legacy) s.integral = Math.fround(s.integral)
  const u =
    p.kp * e +
    (legacy ? Math.fround(p.ki * s.integral) : p.ki * s.integral) +
    (p.kd * (e - s.error)) / seconds
  s.correction = u
  s.error = e
  const motor = (delta: number) =>
    Math.trunc(Math.max(p.pidMin, Math.min(p.pidMax, speed + delta * (delta < 0 ? 1.7 : 1))))
  s.pidLeft = motor(-u)
  s.pidRight = motor(u)
}
