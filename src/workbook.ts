import { decode, encode, headers, settings } from './backup'
import { stops, patternIndex, type Instruction } from './program'
import type { Sheet } from 'read-excel-file/browser'
import type { Row } from 'write-excel-file/browser'
import { type Plan, type Track, planSchema, markers, LIMIT } from './model'
import { instruction } from './program'

const indexFields = Object.keys(instruction.shape)
const fields = ['action', 'index', 'speed', 'checkpoint', 'condition', 'direction']
const format = 'LFM Studio v1'
export async function download(plan: Plan, track: Track) {
  const keys = plan.program ? indexFields : fields
  const data: Row[] = [
    [
      format,
      plan.name,
      plan.program ? 'Index' : 'Marker',
      plan.program?.stop ?? 0,
      JSON.stringify(plan.program?.starts ?? {}),
      plan.program?.defaultSpeed,
      plan.program?.stopPhase,
      JSON.stringify(plan.program?.cpActions ?? {}),
      plan.program?.finishIndex,
      plan.program?.selectedCp,
      plan.program?.inverse,
    ],
    ['No', ...keys].map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#D9EAF6' })),
    ...(plan.program?.rows ?? plan.steps).map((step, i) => [
      i,
      ...keys.map((key) => step[key as keyof typeof step]),
    ]),
  ]
  const { default: writeExcel } = await import('write-excel-file/browser')
  const pg = plan.program,
    n = plan.number
  const supported = (r: Instruction) =>
    r.action !== 'JUMP TO' && (r.trigger !== 'If Line Sensor' || patternIndex(r) >= 0)
  // Retain LFM format for features that have no simulator column.
  if (
    pg &&
    pg.finishIndex === undefined &&
    pg.rows.every(supported) &&
    Object.values(pg.cpActions).every(supported) &&
    Object.keys(pg.cpActions).length === 9 &&
    Object.keys(pg.starts).length === 9
  ) {
    const cp = Array.from({ length: 9 }, (_, i) => track.checkpoints[i]?.id ?? 'cp' + (i + 1))
    if (cp.every((id) => pg.cpActions[id] && pg.starts[id] > 0)) {
      const after = cp.map((id) => pg.starts[id] - 1)
      return writeExcel([
        {
          sheet: 'Info',
          data: [
            ['field', 'value'],
            ['format', 'ichibot-robot-backup-v1'],
            ['robotCode', 'SIMULATOR'],
            ['exportedAt', new Date().toISOString()],
          ],
        },
        {
          sheet: 'Pengaturan Plan',
          data: [
            settings,
            [
              n,
              plan.name,
              pg.stop,
              stops.indexOf(pg.stopPhase),
              pg.selectedCp ?? 0,
              Number(!!pg.inverse),
              pg.defaultSpeed ?? 80,
              JSON.stringify([0, ...after]),
            ],
          ],
        },
        {
          sheet: 'Plan ' + n,
          data: [headers, ...pg.rows.map((r, i) => [i, ...encode(r)])],
          stickyRowsCount: 1,
          columns: headers.map(() => ({ width: 16 })),
        },
        {
          sheet: 'Checkpoint',
          data: [
            ['planNo', 'cp', 'runAfter', ...headers.slice(1)],
            ...cp.map((id, i) => [n, i + 1, after[i], ...encode(pg.cpActions[id])]),
          ],
        },
        { sheet: 'Setting Robot', data: [['part', 'key', 'type', 'value']] },
      ]).toFile('SIMULATOR_Plan_' + n + '.xlsx')
    }
  }
  await writeExcel(data, { columns: [{}, ...keys.map(() => ({ width: 18 }))] }).toFile(
    'LFM-P' + plan.number + '.xlsx',
  )
}
export async function readPlan(file: File, track: Track, number: number) {
  if (file.size > LIMIT) throw Error('Maksimum 10 MB.')
  const { default: read } = await import('read-excel-file/browser')
  const sheets = await read(file)
  if (
    sheets
      .find((s) => s.sheet === 'Info')
      ?.data.some((r) => r[0] === 'format' && r[1] === 'ichibot-robot-backup-v1')
  )
    return readBackup(sheets, track)
  const [meta, columns, ...rows] = sheets[0].data
  const indexed = meta?.[2] === 'Index'
  const keys = indexed
    ? [18, indexFields.length].includes(columns?.length)
      ? indexFields.slice(0, columns.length - 1)
      : indexFields
    : fields
  if (
    meta?.[0] !== format ||
    !['Index', 'Marker'].includes(String(meta[2])) ||
    columns?.join() !== ['No', ...keys].join()
  )
    throw Error('Gunakan .xlsx hasil Export Excel LFM.')
  const items = rows.map((row, i) => {
    if (row[0] !== i) throw Error('Periksa nomor indeks Excel.')
    return Object.fromEntries(keys.map((key, j) => [key, row[j + 1]]))
  })
  const plan = {
    name: meta[1],
    number,
    steps: indexed ? [] : items,
    program: indexed
      ? {
          rows: items,
          stop: meta[3],
          finishIndex: meta[8] ?? undefined,
          selectedCp: meta[9] ?? undefined,
          inverse: meta[10] ?? undefined,
          starts: JSON.parse(String(meta[4])),
          defaultSpeed: meta[5] ?? undefined,
          stopPhase: meta[6] ?? undefined,
          cpActions: JSON.parse(String(meta[7] ?? '{}')),
        }
      : undefined,
  }
  const validated = planSchema.parse(plan)
  const points = markers(track)
  if (validated.steps.some((step) => !points.some((cp) => cp.id === step.checkpoint)))
    throw Error('Checkpoint tidak ada pada lintasan ini.')
  return [validated]
}

function readBackup(sheets: Sheet[], track: Track): Plan[] {
  const sheet = (name: string) => sheets.find((s) => s.sheet === name)!.data
  const [cols, ...plans] = sheet('Pengaturan Plan')
  const [cpCols, ...actions] = sheet('Checkpoint')
  if (
    cols.slice(0, 8).join() !== settings.slice(0, 8).join() ||
    cpCols.slice(3).join() !== headers.slice(1).join() ||
    !plans.length
  )
    throw Error('Format backup')
  return plans.map(([number, name, stop, phase, selectedCp, inverse, defaultSpeed]) => {
    const [keys, ...data] = sheet('Plan ' + number)
    if (
      keys.join() !== headers.join() ||
      typeof phase !== 'number' ||
      !stops[phase] ||
      ![0, 1].includes(Number(inverse))
    )
      throw Error('Pengaturan plan')
    const rows = data.map(([index, ...fields], i) => {
      if (i !== index) throw Error('Urutan indeks')
      return decode(fields)
    })
    const starts: Record<string, number> = {},
      cpActions: Record<string, Instruction> = {}
    for (const [n, cp, after, ...fields] of actions) {
      if (n !== number) continue
      if (
        typeof cp !== 'number' ||
        !Number.isInteger(cp) ||
        cp < 1 ||
        cp > 9 ||
        typeof after !== 'number' ||
        after < 0
      )
        throw Error('Checkpoint')
      const id = track.checkpoints[cp - 1]?.id ?? 'cp' + cp
      starts[id] = after + 1
      cpActions[id] = decode(fields)
    }
    return planSchema.parse({
      number,
      name,
      steps: [],
      program: {
        rows,
        stop,
        stopPhase: stops[phase],
        selectedCp,
        inverse: !!inverse,
        defaultSpeed,
        starts,
        cpActions,
      },
    })
  })
}
