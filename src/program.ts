import { z } from 'zod'

export const slots = 151
export const motion = ['FORWARD', 'Turn LEFT', 'Turn RIGHT', 'BACKWARD', 'PAUSE', 'JUMP TO'] as const
export const logic = ['OR', 'XOR', 'EQUAL'] as const
export const grippers = ['STAND BY', 'PICK 1', 'PICK 2', 'PICK 3', 'DROP 1', 'DROP 2', 'DROP 3'] as const
// Bit zero represents S1. The 14 switches are displayed in reverse bit order.
export const patterns = [
  1560,
  8193,
  12291,
  14343,
  15375,
  15903,
  1,
  3,
  7,
  31,
  483,
  966,
  972,
  8192,
  12288,
  14336,
  15872,
  12768,
  6384,
  3312,
  16383,
  0,
  16383,
  ...Array.from({ length: 14 }, (_, i) => 1 << i),
]
const integer = (max: number, min = 0) => z.number().int().min(min).max(max)
export const triggers = ['Motion', 'If Line Sensor', 'A0 <', 'A0 >', 'A15 <', 'A15 >'] as const
export const delays = ['ms', 'degree', 'encL', 'encR'] as const
export const timers = ['ms', 'cm', 'encL', 'encR'] as const
export const stops = ['Action', 'Speed A', 'Speed B'] as const
export const instruction = z.object({
  trigger: z.enum(triggers).default('Motion'),
  mask: integer(16383).default(192),
  logic: z.enum(logic).default('OR'),
  action: z.enum(motion).default('FORWARD'),
  jump: integer(150).default(0),
  brake: integer(99).default(0),
  delay: integer(9999).default(0),
  left: integer(255, -255).default(0),
  right: integer(255, -255).default(0),
  fan: integer(9).default(0),
  gripper: z.enum(grippers).default('STAND BY'),
  speedA: integer(255).default(80),
  timerA: integer(99999).default(500),
  speedB: integer(255).default(40),
  timerB: integer(99999).default(0),
  line: z.enum(['BLACK', 'WHITE']).default('BLACK'),
  follow: z.enum(['CENTER', 'LEFT', 'RIGHT']).default('CENTER'),
  threshold: integer(4095).default(2048),
  jumpPlan: integer(99).default(0),
  delayUnit: z.enum(delays).default('ms'),
  unitA: z.enum(timers).default('ms'),
  unitB: z.enum(timers).default('ms'),
  modeB: z.enum(['LOCK', 'FREE']).default('LOCK'),
  slot: integer(5, 1).default(3),
  cal: integer(4).default(0),
  patternId: integer(patterns.length - 1).nullish(),
})
export const programSchema = z.object({
  stop: integer(150),
  selectedCp: integer(99).optional(),
  inverse: z.boolean().optional(),
  finishIndex: integer(150).optional(),
  stopPhase: z.enum(stops).default('Speed A'),
  cpActions: z.record(z.string(), instruction).default({}),
  defaultSpeed: integer(255).optional(),
  rows: z.array(instruction).length(slots),
  starts: z.record(z.string(), integer(150)).default({}),
})
export type Instruction = z.infer<typeof instruction>
export type Program = z.infer<typeof programSchema>
export function blankIndex() {
  return instruction.parse({
    trigger: 'If Line Sensor',
    ...pattern(0),
    delay: 100,
    left: 50,
    right: 50,
    speedA: 90,
    timerA: 0,
    speedB: 10,
  })
}
export function newProgram(speed = 80): Program {
  return {
    stop: 0,
    stopPhase: 'Speed A',
    cpActions: {},
    defaultSpeed: speed,
    starts: {},
    rows: Array.from({ length: slots }, (_, i) =>
      i === 0 ? instruction.parse({ speedA: speed, timerA: 250, speedB: 10 }) : blankIndex(),
    ),
  }
}
export function matchesMask(row: Instruction, signals: boolean[]) {
  const bits = signals.reduce((bits, hit) => (bits << 1) | Number(hit), 0)
  // Preset groups can cross the center. Custom masks keep their selected logic.
  switch (patternIndex(row)) {
    case 0:
      return bits === 0x3333
    case 13:
      return !!(bits & 0x3000)
    case 10:
      return !!(bits & 3) && !!(bits & 480)
    case 11:
      return !!(bits & 6) && !!(bits & 960)
    case 12:
      return !!(bits & 12) && !!(bits & 960)
    case 17:
      return !!(bits & 12288) && !!(bits & 480)
    case 18:
      return !!(bits & 6144) && !!(bits & 240)
    case 19:
      return !!(bits & 3072) && !!(bits & 240)
  }
  if (row.logic === 'EQUAL') return bits === row.mask
  const shared = bits & row.mask
  return row.logic === 'OR' ? !!shared : !!(shared & 0x3f80) && !!(shared & 127)
}
function flipEncoder<T extends Instruction['unitA'] | Instruction['delayUnit']>(u: T) {
  return (u === 'encR' ? 'encL' : u === 'encL' ? 'encR' : u) as T
}
export function mirror(row: Instruction): Instruction {
  const mask = Number.parseInt(row.mask.toString(2).padStart(14, '0').split('').reverse().join(''), 2)
  const action =
    row.action === 'Turn LEFT' ? 'Turn RIGHT' : row.action === 'Turn RIGHT' ? 'Turn LEFT' : row.action
  return {
    ...row,
    mask,
    action,
    trigger: row.trigger.replace(/^A(0|15)/, (a) => (a === 'A0' ? 'A15' : 'A0')) as Instruction['trigger'],
    delayUnit: flipEncoder(row.delayUnit),
    unitA: flipEncoder(row.unitA),
    unitB: flipEncoder(row.unitB),
    left: row.right,
    right: row.left,
    follow: row.follow === 'LEFT' ? 'RIGHT' : row.follow === 'RIGHT' ? 'LEFT' : 'CENTER',
  }
}
export function colorPlan(): Program {
  const program = newProgram()
  program.defaultSpeed = 80
  program.stop = 2
  program.rows[0] = instruction.parse({ delay: 50, speedB: 10, speedA: 90, timerA: 740 })
  program.rows[1] = instruction.parse({
    trigger: 'If Line Sensor',
    mask: patterns[14],
    action: 'Turn LEFT',
    right: 150,
    delay: 120,
    delayUnit: 'encR',
    modeB: 'FREE',
    timerB: 99999,
    speedB: 100,
    speedA: 100,
    timerA: 260,
    line: 'WHITE',
  })
  program.rows[2] = instruction.parse({
    trigger: 'If Line Sensor',
    mask: patterns[4],
    logic: 'XOR',
    delay: 30,
    left: 90,
    right: 90,
    speedA: 120,
    timerA: 1160,
    speedB: 10,
    slot: 4,
  })
  return program
}

export function pattern(i: number): Pick<Instruction, 'mask' | 'logic' | 'patternId'> {
  return {
    mask: patterns[i],
    patternId: i,
    logic: [0, 20, 21].includes(i)
      ? 'EQUAL'
      : (i >= 1 && i <= 5) || (i >= 10 && i <= 12) || (i >= 17 && i <= 19)
        ? 'XOR'
        : 'OR',
  }
}
export function patternIndex(row: Pick<Instruction, 'mask' | 'logic' | 'patternId'>) {
  const { patternId, mask, logic } = row
  if (patternId != null && patterns[patternId] === mask && pattern(patternId).logic === logic)
    return patternId
  return patterns.findIndex((v, i) => v === mask && pattern(i).logic === logic)
}
export function changeAction(action: Instruction['action']): Partial<Instruction> {
  const [left, right] = {
    'Turn LEFT': [-100, 150],
    'Turn RIGHT': [150, -100],
    FORWARD: [90, 90],
    BACKWARD: [-90, -90],
    PAUSE: [0, 0],
    'JUMP TO': [0, 0],
  }[action]
  return { action, left, right }
}

export function techCupSector(): Program {
  const p = newProgram(35)
  for (let i = 1; i <= 3; i++) p.rows[i] = instruction.parse({ speedA: 35, timerA: 250 })
  p.stop = 3
  Object.assign(p.rows[0], { timerA: 31, unitA: 'cm' })
  Object.assign(p.rows[1], {
    action: 'Turn RIGHT',
    left: 150,
    right: -150,
    delay: 125,
    delayUnit: 'degree',
    speedA: 25,
    timerA: 26,
    unitA: 'cm',
  })
  Object.assign(p.rows[2], { trigger: 'If Line Sensor', mask: 240, speedA: 35, timerA: 23, unitA: 'cm' })
  p.stopPhase = 'Action'
  Object.assign(p.rows[3], { left: 150, right: 150, delay: 152, delayUnit: 'encL', timerA: 0 })

  return p
}
