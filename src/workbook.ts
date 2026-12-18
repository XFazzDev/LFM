import type { Row } from 'write-excel-file/browser'
import { type Plan, type Track, planSchema, markers, LIMIT } from './model'
import { instruction } from './program'

const indexFields = Object.keys(instruction.shape)
const fields = ['action', 'index', 'speed', 'checkpoint', 'condition', 'direction']
const format = 'LFM Studio v1'
export async function download(plan: Plan) {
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
    ],
    ['No', ...keys].map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#D9EAF6' })),
    ...(plan.program?.rows ?? plan.steps).map((step, i) => [
      i,
      ...keys.map((key) => step[key as keyof typeof step]),
    ]),
  ]
  const { default: writeExcel } = await import('write-excel-file/browser')
  await writeExcel(data, { columns: [{}, ...keys.map(() => ({ width: 18 }))] }).toFile(
    'LFM-P' + plan.number + '.xlsx',
  )
}
export async function readPlan(file: File, track: Track, number: number) {
  if (file.size > LIMIT) throw Error('Maksimum 10 MB.')
  const { readSheet } = await import('read-excel-file/browser')
  const [meta, columns, ...rows] = await readSheet(file)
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
  return validated
}
