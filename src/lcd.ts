import { factoryProfiles, gains, hardwareSchema, type Hardware, type Profile } from './hardware'
import {
  changeAction,
  delays,
  grippers,
  instruction,
  logic,
  mirror,
  motion,
  pattern,
  patternIndex,
  blankIndex,
  stops,
  timers,
  triggers,
  type Instruction,
  type Program,
} from './program'
import { selectPlan, clamp, markers, useLibrary, type Track } from './model'
import type { Runtime } from './runtime'
import { toast } from 'sonner'

type Page =
  | 'Home'
  | 'MAIN MENU'
  | 'Hardware Menu'
  | 'Motor DC'
  | 'Encoder'
  | 'Buzzer'
  | 'Line Sensor'
  | 'Setting'
  | 'Advance Menu'
  | 'Checkpoint'
  | 'Index'
  | 'Advance index'
  | 'With Action'
  | 'Mirror Plan'
  | 'Reset Setting'
  | 'Reset Data'
  | 'Name'
  | 'Block'
type Position = { page: Page; cursor: number }
export type Nav = Position & {
  stack: Position[]
  index: number
  slot: number
  cp: number
  cal: number
  block: number
  copy?: Instruction
  from: number
  to: number
}
export function home(): Nav {
  return { page: 'Home', cursor: 0, stack: [], index: 0, slot: 2, cp: 0, cal: 0, block: 0, from: 0, to: 150 }
}
type Command = 'calibrate' | 'sensor' | 'plan' | 'motor' | 'resetEnc' | 'beep' | 'reset'
type Row = { label: string; value?: string; select?: () => void; adjust?: (delta: number) => void }
const pad = (v: number) => String(v).padStart(3, '0')
export function screen(t: Track, state: Runtime, key = '', long = false) {
  const { sim: s, nav: n } = state
  const { page, cursor, index } = n
  let nav = { ...n },
    command: Command | undefined,
    origin: string | undefined
  const plan = t.plans[t.selectedPlan],
    pg = plan.program,
    h = t.hardware
  const points = markers(t).filter((p) => p.id !== 'finish')
  const cp = points[n.cp + 1]?.id
  let title: string = page
  const save = (changes: Partial<Track>) => useLibrary.getState().save({ ...t, ...changes })
  const hw = (changes: Partial<Hardware>) => save({ hardware: { ...h, ...changes } })
  const program = (changes: Partial<Program>) => {
    if (pg) save({ plans: t.plans.map((p) => (p === plan ? { ...p, program: { ...pg, ...changes } } : p)) })
  }
  function go(page: Page) {
    nav = { ...nav, page, cursor: 0, stack: [...n.stack, { page: n.page, cursor }] }
  }
  function back() {
    const stack = [...n.stack]
    nav = { ...nav, ...(stack.pop() ?? { page: 'Home', cursor: 0 }), stack }
  }
  const item = (label: string, select: () => void, value = '»'): Row => ({ label, select, value })
  const link = (label: Page) => item(label, () => go(label))
  const number = (
    label: string,
    value: number,
    min: number,
    max: number,
    set: (v: number) => void,
    unit = '',
    step = 1,
  ): Row => ({ label, value: value + unit, adjust: (d) => set(clamp(value + d * step, min, max)) })
  const choose = <T extends string>(
    label: string,
    value: T,
    options: readonly T[],
    set: (v: T) => void,
  ): Row => ({
    label,
    value,
    adjust: (d) => set(options[(options.indexOf(value) + Math.sign(d) + options.length) % options.length]),
  })
  const toggle = (label: string, on: boolean, fn: () => void): Row => ({
    label,
    value: on ? 'On' : 'Off',
    adjust: fn,
    select: fn,
  })
  const planRow: Row = {
    label: 'SET PLAN ' + plan.number,
    value: plan.name,
    adjust: (d) => save(selectPlan(t, (t.selectedPlan + Math.sign(d) + t.plans.length) % t.plans.length)),
    select: () => {
      if (pg) {
        nav.index = 0
        go('Index')
      } else command = 'plan'
    },
  }
  const speed = number('Default Speed', pg?.defaultSpeed ?? s.speed, 1, 255, (v) => {
    if (pg) program({ defaultSpeed: v })
    else
      save({
        plans: t.plans.map((p) =>
          p !== plan
            ? p
            : {
                ...plan,
                steps: plan.steps.map((step) =>
                  step.checkpoint === state.origin ? { ...step, speed: v } : step,
                ),
              },
        ),
      })
  })
  const backRow = item('Back', back, '')
  let rows: Row[] = []
  switch (page) {
    case 'Home': {
      const stop = plan.steps.find((a) => a.action === 'Stop')
      rows = [
        planRow,
        {
          label: 'Robot Stop Position',
          select: () => {
            if (pg) program({ stopPhase: stops[(stops.indexOf(pg.stopPhase) + 1) % 3] })
            else command = 'plan'
          },
          adjust: (d) => {
            if (pg) program({ stop: clamp(pg.stop + d, 0, 150) })
            else if (stop)
              save({
                plans: t.plans.map((p) =>
                  p !== plan
                    ? p
                    : {
                        ...p,
                        steps: p.steps.map((step) =>
                          step === stop ? { ...step, index: clamp(step.index + d, 0, 999) } : step,
                        ),
                      },
                ),
              })
          },
        },
        {
          label: 'Choose Checkpoint',
          adjust: (d) => {
            origin =
              points[
                (points.findIndex((p) => p.id === state.origin) + Math.sign(d) + points.length) %
                  points.length
              ].id
          },
          select: () => {
            if (pg && cp) {
              nav.cp = Math.max(0, points.findIndex((p) => p.id === state.origin) - 1)
              go('Checkpoint')
            } else command = 'calibrate'
          },
        },
        item('Press OK Enter Menu', () => go('MAIN MENU')),
        { ...speed, label: 'Change Default Speed' },
      ]
      break
    }
    case 'MAIN MENU':
      rows = [
        planRow,
        item(
          'CALIBRATE',
          () => {
            command = 'calibrate'
          },
          'Line Sensor',
        ),
        item('HARDWARE', () => go('Hardware Menu'), 'Setup & Check'),
        item('ADVANCE', () => go('Advance Menu'), 'More Setting'),
      ]
      break
    case 'Hardware Menu':
      rows = [
        link('Line Sensor'),
        link('Motor DC'),
        link('Encoder'),
        link('Buzzer'),
        ...(h.chios === 6
          ? []
          : [choose('Run Control', h.mode, ['LQR', 'PID'] as const, (mode) => hw({ mode }))]),
        item(h.mode + ' Setting', () => go('Setting')),
        backRow,
      ]
      break
    case 'Setting': {
      title = h.mode + ' Setting'
      const p = h.profiles[n.slot],
        g = gains(p)
      const tune = (k: keyof Profile, label: string, min: number, max: number, unit = '') =>
        number(
          label,
          p[k],
          min,
          max,
          (v) => hw({ profiles: h.profiles.map((q, i) => (i === n.slot ? { ...q, [k]: v } : q)) }),
          unit,
          k === 'pidMin' || k === 'min' ? -1 : 1,
        )
      rows = [
        number(h.mode + ' NUM', n.slot + 1, 1, 5, (v) => (nav.slot = v - 1)),
        ...(h.mode === 'PID'
          ? [tune('kp', 'Kp', 0, 255), tune('ki', 'Ki', -99, 99), tune('kd', 'Kd', 0, 255)]
          : [
              tune('qPos', 'Q pos', 1, 99999, ' k' + g.k.toFixed(1)),
              tune('qRate', 'Q rate', 0, 99999, ' k' + g.d.toFixed(1)),
              tune('qInt', 'Q int', 0, 99999, ' k' + g.ki.toFixed(2)),
              tune('effort', 'R effort', 1, 9999),
              tune('filter', 'Filter', 0, 200, 'ms'),
            ]),
        tune(h.mode === 'PID' ? 'pidDt' : 'dt', 'dT', 1, 1000, 'ms'),
        tune(h.mode === 'PID' ? 'pidMax' : 'max', 'Max Speed', 0, 255),
        tune(h.mode === 'PID' ? 'pidMin' : 'min', 'Min Speed', -255, 0),
        backRow,
      ]
      break
    }
    case 'Encoder': {
      const zero = () => {
        command = 'resetEnc'
      }
      rows = [
        item('Enc Val', zero, Math.round(s.encL) + ',' + Math.round(s.encR)),
        item('Odo Dist..', zero, s.odo.toFixed(2) + 'mm'),
        item('Odo Angle', zero, s.angle.toFixed(2) + 'deg'),
        item('Reset Enc', zero),
        number('PPR', h.ppr, 1, 9999, (ppr) => hw({ ppr })),
        number('Wheelbase', h.base, 1, 1000, (base) => hw({ base }), 'mm'),
        number('Wheel Diameter', h.diameter, 1, 500, (diameter) => hw({ diameter }), 'mm'),
        toggle('Invert L', h.invertL, () => hw({ invertL: !h.invertL })),
        toggle('Invert R', h.invertR, () => hw({ invertR: !h.invertR })),
        backRow,
      ]
      break
    }
    case 'Motor DC':
      rows = [
        number('Speed Test', h.testSpeed, 1, 255, (testSpeed) => hw({ testSpeed })),
        number('Delay Test', h.testSeconds, 1, 10, (testSeconds) => hw({ testSeconds }), 's'),
        choose('Test Mode', h.testMode, ['FWD-BWD', 'RGT-LFT', 'LFT-RGT'], (testMode) => hw({ testMode })),
        item('Test Now', () => {
          command = 'motor'
        }),
        toggle('RPM Control', h.rpm, () => hw({ rpm: !h.rpm })),
        {
          ...number('RPM Multiply', h.multiplier, 1, 50, (multiplier) => hw({ multiplier })),
          value: (h.multiplier / 10).toFixed(1) + '×',
        },
        choose('Throttle', h.throttle, ['Off', 'Slow', 'Medium', 'Fast'], (throttle) => hw({ throttle })),
        backRow,
      ]
      break
    case 'Buzzer':
      rows = [
        item('Buzzer Play', () => {
          command = 'beep'
        }),
        toggle('Buzzer', h.buzzer, () => hw({ buzzer: !h.buzzer })),
        backRow,
      ]
      break
    case 'Line Sensor':
      rows = [
        item('Calibration', () => {
          command = 'calibrate'
        }),
        item('Check Sensor', () => {
          command = 'sensor'
        }),
        number('CAL', n.cal, 0, 4, (v) => (nav.cal = v)),
        number('Threshold', h.calibration[n.cal], 0, 255, (v) =>
          hw({ calibration: h.calibration.map((q, i) => (i === n.cal ? v : q)) }),
        ),
        backRow,
      ]
      break
    case 'Advance Menu':
      rows = [
        item('Checkpoint', () => {
          if (pg && cp) go('Checkpoint')
          else command = 'calibrate'
        }),
        item('Mirror Plan', () => {
          if (pg) go('Mirror Plan')
          else command = 'plan'
        }),
        choose('Plan Display', h.display, ['Expert', 'Normal'], (display) => hw({ display })),
        link('Reset Setting'),
        item('Reset Data Plan P' + plan.number, () => go('Reset Data')),
        speed,
        {
          ...number('Lost Line', h.lost, 0, 5000, (lost) => hw({ lost }), 'ms', 10),
          value: h.lost ? h.lost + (h.chios === 6 ? ' tick' : 'ms') : 'OFF',
        },
        ...(h.chios === 6 ? [item('PID Setting', () => go('Setting'))] : []),
        item('Robot Name', () => go('Name')),
        backRow,
      ]
      break
    case 'Name': {
      const alphabet = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'
      rows = Array.from({ length: 20 }, (_, i) =>
        choose('Char ' + (i + 1), h.name[i] ?? ' ', [...alphabet], (v) => {
          const a = h.name.padEnd(20, ' ').split('')
          a[i] = v
          hw({ name: a.join('').trimEnd() || 'U' })
        }),
      )
      title = h.name
      rows.push(backRow)
      break
    }
    case 'Reset Setting':
    case 'Reset Data':
      rows = [
        item('Cancel', back),
        item('Confirm', () => {
          if (page === 'Reset Setting')
            save({
              hardware:
                h.chios === 6
                  ? {
                      ...hardwareSchema.parse({}),
                      chios: 6,
                      mode: 'PID',
                      profiles: factoryProfiles(6),
                      alternateProfiles: h.alternateProfiles,
                      previousMode: h.previousMode,
                    }
                  : hardwareSchema.parse({}),
            })
          else if (pg)
            program({
              rows: pg.rows.map(blankIndex),
              finishIndex: undefined,
              starts: {},
              cpActions: {},
              stop: 0,
            })
          else command = 'plan'
          back()
        }),
      ]
      break
    case 'Mirror Plan':
      rows = [
        number('From Index', n.from, 0, n.to, (v) => (nav.from = v)),
        number('To Index', n.to, n.from, 150, (v) => (nav.to = v)),
        item('Mirror Now', () => {
          if (pg) program({ rows: pg.rows.map((r, i) => (i >= n.from && i <= n.to ? mirror(r) : r)) })
          back()
        }),
        backRow,
      ]
      break
    case 'Checkpoint':
      if (cp && pg)
        rows = [
          number('CP Number', n.cp + 1, 1, points.length - 1, (v) => (nav.cp = v - 1)),
          number('Run After', Math.max(0, (pg.starts[cp] ?? 1) - 1), 0, 149, (v) =>
            program({ starts: { ...pg.starts, [cp]: v + 1 } }),
          ),
          link('With Action'),
          backRow,
        ]
      break
    case 'Advance index': {
      if (!pg) break
      const a = [...pg.rows],
        r = a[index]
      const commit = () => {
        program({ rows: a })
        back()
      }
      rows = [
        item('Copy Index', () => {
          nav.copy = r
          back()
        }),
        item('Paste Index', () => {
          if (n.copy) {
            a[index] = n.copy
            commit()
          } else toast.info('Salin indeks terlebih dahulu.')
        }),
        item('Delete Index', () => {
          a.splice(index, 1)
          a.push(blankIndex())
          commit()
        }),
        item('Insert Before', () => {
          a.splice(index, 0, blankIndex())
          a.pop()
          commit()
        }),
        item('Mirror Index', () => {
          a[index] = mirror(r)
          commit()
        }),
        backRow,
      ]
      break
    }
    case 'Index':
    case 'Block':
    case 'With Action': {
      if (!pg) break
      const isCP = page === 'With Action'
      const r = isCP ? (pg.cpActions[cp] ?? instruction.parse({ timerA: 0 })) : pg.rows[index]
      const patch = (v: Partial<Instruction>) => {
        const row = { ...r, ...v }
        if (isCP) program({ cpActions: { ...pg.cpActions, [cp]: row } })
        else program({ rows: pg.rows.map((old, i) => (i === index ? row : old)) })
      }
      const field = (label: string, k: keyof Instruction, min = 0, max = 255) =>
        number(label, Number(r[k]), min, max, (v) => patch({ [k]: v }))
      const mask = Math.max(0, patternIndex(r))
      const groups: [string, Row[]][] = [
        [
          'T Trigger',
          [
            choose('Trigger', r.trigger, triggers, (trigger) => patch({ trigger })),
            ...(r.trigger === 'If Line Sensor'
              ? [
                  number('Pattern', mask, 0, 36, (i) => patch(pattern(i))),
                  choose('Logic', r.logic, logic, (logic) => patch({ logic })),
                ]
              : r.trigger === 'Motion'
                ? []
                : [field('ADC', 'threshold', 0, 4095)]),
          ],
        ],
        [
          'A Action',
          [
            choose('Action', r.action, motion, (a) => patch(changeAction(a))),
            ...(r.action === 'JUMP TO'
              ? [field('Plan', 'jumpPlan', 0, 99), field('Index', 'jump', 0, 150)]
              : [field('Brake', 'brake', 0, 99), field('Left', 'left', -255), field('Right', 'right', -255)]),
          ],
        ],
        [
          'B Delay',
          [
            field('Delay', 'delay', 0, 9999),
            choose('Unit', r.delayUnit, delays, (delayUnit) => patch({ delayUnit })),
          ],
        ],
        ['C Line', [choose('Line', r.line, ['BLACK', 'WHITE'], (line) => patch({ line }))]],
        ['D Fan', [field('Fan', 'fan', 0, 9)]],
        ['E Gripper', [choose('Gripper', r.gripper, grippers, (gripper) => patch({ gripper }))]],
        [
          'F Speed A',
          [
            field('Speed A', 'speedA'),
            field('Timer A', 'timerA', 0, 99999),
            choose('Unit A', r.unitA, timers, (unitA) => patch({ unitA })),
          ],
        ],
        [
          'G Speed B',
          [
            field('Speed B', 'speedB'),
            field('Timer B', 'timerB', 0, 99999),
            choose('Unit B', r.unitB, timers, (unitB) => patch({ unitB })),
            choose('Mode B', r.modeB, ['LOCK', 'FREE'], (modeB) => patch({ modeB })),
          ],
        ],
        [
          'H Follow',
          [choose('Follow', r.follow, ['CENTER', 'LEFT', 'RIGHT'], (follow) => patch({ follow }))],
        ],
        [
          'I Control',
          [field(h.mode, 'slot', 1, 5), field('CAL', 'cal', 0, 4), ...(isCP ? [] : [link('Advance index')])],
        ],
      ]
      title = isCP ? 'With Action CP' + (n.cp + 1) : 'SET P' + plan.number + ' – I:' + pad(index)
      if (isCP) {
        rows = [
          toggle('Status', !!pg.cpActions[cp], () => {
            const cpActions = { ...pg.cpActions }
            if (cpActions[cp]) delete cpActions[cp]
            else cpActions[cp] = r
            program({ cpActions })
          }),
          ...groups.slice(1).flatMap((g) => g[1]),
          backRow,
        ]
      } else if (page === 'Block') {
        title = groups[n.block][0]
        rows = [...groups[n.block][1], backRow]
      } else
        rows = [
          { ...number('Index', index, 0, 150, (v) => (nav.index = v)), select: () => (nav.cursor = 1) },
          ...(h.display === 'Normal'
            ? groups.map(([label], i) =>
                item(label, () => {
                  nav.block = i
                  go('Block')
                }),
              )
            : groups.flatMap((g) => g[1])),
          backRow,
        ]
      break
    }
  }
  if (!rows.length) rows = [backRow]
  const selected = rows[cursor]
  if (key === 'OKR' && page === 'Index' && cursor > 0) nav.cursor = 0
  else if (key === 'OKR') back()
  else if (key === 'OKL' && long && page === 'Index') go('Advance index')
  else if (
    key === 'OKL' &&
    page === 'Index' &&
    h.display === 'Expert' &&
    ['Line', 'Follow', h.mode].includes(selected?.label)
  ) {
    const next = rows.findIndex(
      (r) => r.label === { Line: 'Fan', Follow: 'CAL', [h.mode]: 'Gripper' }[selected.label],
    )
    if (next >= 0) nav.cursor = next
  } else if (key === 'OKL') selected?.select?.()
  else if (key === 'UPL' || key === 'DWNL')
    nav.cursor = (cursor + rows.length + (key === 'UPL' ? -1 : 1)) % rows.length
  else if (key === 'UPR' || key === 'DWNR') {
    const repeat = page === 'Setting' && h.mode === 'PID' ? (cursor >= 1 && cursor <= 3 ? 10 : 1) : 5
    selected?.adjust?.((key === 'UPR' ? 1 : -1) * (long ? repeat : 1))
  }
  return { nav, rows, title, command, origin }
}
