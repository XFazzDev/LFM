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
export const instruction = z.object({
  trigger: z.enum(['Motion', 'If Line Sensor']).default('Motion'),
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
})
export const programSchema = z.object({
  stop: integer(150),
  defaultSpeed: integer(255).optional(),
  rows: z.array(instruction).length(slots),
  starts: z.record(z.string(), integer(150)).default({}),
})
export type Instruction = z.infer<typeof instruction>
export type Program = z.infer<typeof programSchema>
export function newProgram(speed = 80): Program {
  return {
    stop: 0,
    starts: {},
    rows: Array.from({ length: slots }, () => instruction.parse({ speedA: speed })),
  }
}
export function matchesMask(row: Instruction, signals: boolean[]) {
  const bits = signals.reduce((bits, hit) => (bits << 1) | Number(hit), 0)
  if (row.logic === 'EQUAL') return bits === row.mask
  const shared = bits & row.mask
  return row.logic === 'OR' ? !!shared : shared !== 0 && (shared & (shared - 1)) === 0
}
export function mirror(row: Instruction): Instruction {
  const mask = Number.parseInt(row.mask.toString(2).padStart(14, '0').split('').reverse().join(''), 2)
  const action =
    row.action === 'Turn LEFT' ? 'Turn RIGHT' : row.action === 'Turn RIGHT' ? 'Turn LEFT' : row.action
  return {
    ...row,
    mask,
    action,
    left: row.right,
    right: row.left,
    follow: row.follow === 'LEFT' ? 'RIGHT' : row.follow === 'RIGHT' ? 'LEFT' : 'CENTER',
  }
}
export function colorPlan(): Program {
  const program = newProgram()
  program.defaultSpeed = 80
  program.stop = 2
  program.rows[0] = instruction.parse({ delay: 50, speedA: 90, timerA: 740 })
  program.rows[1] = instruction.parse({
    trigger: 'If Line Sensor',
    mask: patterns[14],
    action: 'Turn LEFT',
    right: 150,
    delay: 120,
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
  })
  return program
}
