import {
  delays,
  grippers,
  instruction,
  motion,
  pattern,
  patternIndex,
  slots,
  stops,
  timers,
  triggers,
  programSchema,
  type Instruction,
} from './program'
import type { Plan } from './model'
export const headers =
  'indexNo sensor_type sensor_value ACT D B mode_delay L R fan_status gripper_status SA SB TA TB line_color mode_TA mode_TB SB_MODE RUN_MODE PID_NUM NUM_CAL'.split(
    ' ',
  )
export const settings =
  'planNo planName stopAtIndex stopAtStep selectedCpNumber inverseStatus defaultSpeed cpIndex version schemaVersion fwVersion'.split(
    ' ',
  )
const sides = ['CENTER', 'LEFT', 'RIGHT'] as const
function at<T>(list: readonly T[], i: number) {
  if (list[i] === undefined) throw Error('Kode indeks tidak dikenal')
  return list[i]
}
export function decode(values: unknown[]) {
  if (values.length !== 21 || !values.every(Number.isInteger)) throw Error('Data indeks tidak valid')
  const [
    type,
    sensor,
    act,
    delay,
    brake,
    d,
    l,
    r,
    fan,
    g,
    speedA,
    speedB,
    timerA,
    timerB,
    color,
    a,
    b,
    free,
    side,
    pid,
    cal,
  ] = values as number[]
  return instruction.parse({
    trigger: at(triggers, type),
    ...(type < 2 ? pattern(sensor) : { threshold: sensor }),
    action: at(motion, act),
    delay,
    brake,
    delayUnit: at(delays, d),
    left: l,
    right: r,
    fan,
    gripper: at(grippers, g),
    speedA,
    speedB,
    timerA,
    timerB,
    line: at(['BLACK', 'WHITE'], color),
    unitA: at(timers, a),
    unitB: at(timers, b),
    modeB: at(['LOCK', 'FREE'], free),
    follow: at(sides, side),
    slot: pid + 1,
    cal,
  })
}
export function encode(r: Instruction) {
  const type = triggers.indexOf(r.trigger)
  return [
    type,
    type > 1 ? r.threshold : Math.max(0, patternIndex(r)),
    motion.indexOf(r.action),
    r.delay,
    r.brake,
    delays.indexOf(r.delayUnit),
    r.left,
    r.right,
    r.fan,
    grippers.indexOf(r.gripper),
    r.speedA,
    r.speedB,
    r.timerA,
    r.timerB,
    Number(r.line === 'WHITE'),
    timers.indexOf(r.unitA),
    timers.indexOf(r.unitB),
    Number(r.modeB === 'FREE'),
    sides.indexOf(r.follow),
    r.slot - 1,
    r.cal,
  ]
}
// Numeric fields in the same order as the simulator worksheet, excluding indexNo.
const presets = {
  1: [
    [0, 0, 0, 20, 0, 0, 0, 0, 0, 0, 90, 10, 0, 0, 0, 3, 0, 0, 0, 2, 0],
    [1, 8, 0, 80, 30, 1, 110, -80, 0, 0, 90, 10, 50, 0, 0, 0, 0, 0, 1, 2, 0],
    [1, 15, 1, 100, 15, 0, -70, 120, 0, 0, 90, 10, 370, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 15, 1, 60, 20, 0, -100, 150, 0, 0, 90, 10, 245, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 8, 2, 40, 30, 0, 150, -100, 0, 0, 90, 10, 70, 0, 0, 0, 0, 0, 0, 2, 0],
  ],
  4: [
    [0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 90, 60, 90, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 8, 2, 125, 1, 0, 150, -180, 0, 0, 100, 100, 60, 0, 0, 0, 0, 1, 0, 2, 0],
    [1, 8, 2, 45, 0, 0, 150, -100, 0, 0, 125, 10, 110, 0, 0, 0, 0, 0, 0, 3, 0],
    [1, 15, 1, 90, 7, 0, -140, 100, 0, 0, 90, 10, 125, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 15, 1, 140, 5, 0, -100, 150, 0, 0, 90, 10, 750, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 15, 1, 100, 0, 0, -125, 150, 0, 0, 90, 10, 70, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 15, 1, 99, 0, 0, -125, 150, 0, 0, 90, 10, 110, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 8, 2, 80, 0, 1, 150, -125, 0, 0, 70, 10, 80, 0, 0, 0, 0, 0, 0, 2, 0],
    [1, 8, 2, 81, 0, 1, 150, -125, 0, 0, 70, 10, 330, 0, 0, 0, 0, 0, 0, 2, 0],
  ],
}
const unused = [1, 0, 0, 100, 0, 0, 50, 50, 0, 0, 90, 10, 0, 0, 0, 0, 0, 0, 0, 2, 0]
const cpDefault = [0, 0, 0, 150, 0, 0, 30, 30, 0, 0, 90, 10, 0, 0, 0, 0, 0, 0, 0, 2, 0]
export function referencePlan(number: 1 | 4, cpIds: string[] = []): Plan {
  const rows = Array.from({ length: slots }, (_, i) => decode(presets[number][i] ?? unused))
  const ids = Array.from({ length: 9 }, (_, i) => cpIds[i] ?? 'cp' + (i + 1))
  const oval = number === 1
  return {
    number,
    name: oval ? 'Oval ikut garis' : 'Ganti warna garis',
    steps: [],
    program: programSchema.parse({
      rows,
      stop: oval ? 4 : 8,
      stopPhase: oval ? 'Speed B' : 'Speed A',
      defaultSpeed: oval ? 90 : 80,
      selectedCp: oval ? 1 : 0,
      starts: Object.fromEntries(ids.map((id) => [id, 1])),
      cpActions: Object.fromEntries(ids.map((id) => [id, decode(cpDefault)])),
    }),
  }
}
