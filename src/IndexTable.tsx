import { useState } from 'react'
import { Button, Modal } from './ui'
import {
  logic,
  motion,
  grippers,
  mirror,
  patterns,
  instruction,
  type Instruction,
  type Program,
} from './program'
import { useRobot } from './runtime'
import { type Track, markers } from './model'

const columns = {
  trigger: 'Trigger',
  action: 'Action',
  brake: 'Break',
  delay: 'Delay',
  left: 'Left',
  right: 'Right',
  fan: 'Fan',
  gripper: 'Gripper',
  speedA: 'Speed A',
  timerA: 'Timer A',
  speedB: 'Speed B',
  timerB: 'Timer B',
  line: 'Line',
  follow: 'Follow',
}
const keys = Object.keys(columns) as (keyof typeof columns)[]
const options = {
  trigger: ['Motion', 'If Line Sensor'],
  action: motion,
  logic,
  gripper: grippers,
  line: ['BLACK', 'WHITE'],
  follow: ['CENTER', 'LEFT', 'RIGHT'],
}
const sizes = {
  brake: [0, 99],
  delay: [0, 9999],
  left: [-255, 255],
  right: [-255, 255],
  fan: [0, 9],
  speedA: [0, 255],
  timerA: [0, 99999],
  speedB: [0, 255],
  timerB: [0, 99999],
  jump: [0, 150],
}
function maskText(mask: number) {
  return mask.toString(2).padStart(14, '0').replaceAll('0', '_').replaceAll('1', '■')
}
function RowEditor({
  row,
  index,
  save,
  close,
}: {
  row: Instruction
  index: number
  save: (r: Instruction) => void
  close: () => void
}) {
  const [draft, set] = useState(row)
  const [error, fail] = useState(false)
  function choice(key: keyof typeof options, label: string) {
    return (
      <label key={key}>
        {label}
        <select value={draft[key]} onChange={(e) => set({ ...draft, [key]: e.target.value })}>
          {options[key].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
    )
  }
  function numeric(key: keyof typeof sizes, label: string) {
    return (
      <label key={key}>
        {label}
        <input
          type="number"
          min={sizes[key][0]}
          max={sizes[key][1]}
          value={Number.isNaN(draft[key]) ? '' : draft[key]}
          onChange={(e) => set({ ...draft, [key]: e.target.valueAsNumber })}
        />
      </label>
    )
  }
  return (
    <Modal title={'Edit indeks ' + String(index).padStart(3, '0')} close={close}>
      <form
        className="idx-editor"
        onSubmit={(e) => {
          e.preventDefault()
          const parsed = instruction.safeParse(draft)
          if (!parsed.success) return fail(true)
          save(parsed.data)
          close()
        }}
      >
        {choice('trigger', 'Trigger')}
        {choice('action', 'Action')}
        {draft.action === 'JUMP TO' && numeric('jump', 'Indeks tujuan')}
        {draft.trigger === 'If Line Sensor' && (
          <>
            {choice('logic', 'Logika')}
            <label>
              Pola sensor
              <select
                value={patterns.indexOf(draft.mask)}
                onChange={(e) => set({ ...draft, mask: patterns[Number(e.target.value)] })}
              >
                <option value={-1} disabled>
                  Kustom
                </option>
                {patterns.map((m, i) => (
                  <option key={i} value={i}>
                    {i} · {maskText(m)}
                  </option>
                ))}
              </select>
            </label>
            <div className="col-span-2">
              S14 kiri → S1 kanan
              <div className="signals">
                {Array.from({ length: 14 }, (_, i) => (
                  <button
                    type="button"
                    key={i}
                    aria-pressed={!!(draft.mask & (1 << (13 - i)))}
                    onClick={() => set({ ...draft, mask: draft.mask ^ (1 << (13 - i)) })}
                  >
                    {14 - i}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {(['brake', 'delay', 'left', 'right', 'speedA', 'timerA', 'speedB', 'timerB', 'fan'] as const).map(
          (key) =>
            numeric(
              key,
              columns[key] +
                (key === 'fan'
                  ? ' (s)'
                  : key === 'delay' || key === 'brake' || key.startsWith('timer')
                    ? ' (ms)'
                    : ''),
            ),
        )}
        {choice('gripper', 'Gripper')}
        {choice('line', 'Line')}
        {choice('follow', 'Follow')}
        {error && <p className="col-span-2 text-rose-400">Periksa nilai setiap kolom.</p>}
        <div className="flex gap-2 flex-wrap col-span-2">
          <Button type="button" size="sm" variant="outline" onClick={() => set(mirror(draft))}>
            Mirror
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => set(instruction.parse({}))}>
            Reset indeks
          </Button>
          <Button type="submit" size="sm" variant="blue" className="ml-auto">
            Simpan
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export function IndexTable({
  track,
  program,
  change,
}: {
  track: Track
  program: Program
  change: (value: Program) => void
}) {
  const [edit, setEdit] = useState<number | null>(null)
  const origin = useRobot((s) => s.origin)
  const index = useRobot((s) => s.sim.index)
  const [copy, copyRow] = useState<Instruction>()
  function patch(index: number, row: Instruction) {
    const rows = [...program.rows]
    rows[index] = row
    change({ ...program, rows })
  }
  return (
    <>
      <div className="idx-settings flex items-center gap-3 p-3 flex-wrap">
        <strong>Data Index (151/151)</strong>
        <label>
          Stop at{' '}
          <input
            type="number"
            min="0"
            max="150"
            key={program.stop}
            defaultValue={program.stop}
            onBlur={(e) => {
              if (e.target.value && e.target.validity.valid)
                change({ ...program, stop: e.target.valueAsNumber })
              else e.target.value = String(program.stop)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
        <label>
          {markers(track).find((m) => m.id === origin)?.name} · Mulai i{' '}
          <input
            key={origin + (program.starts[origin] ?? 0)}
            type="number"
            min={0}
            max={program.stop}
            defaultValue={program.starts[origin] ?? 0}
            onBlur={(e) => {
              if (e.target.value && e.target.validity.valid)
                change({ ...program, starts: { ...program.starts, [origin]: e.target.valueAsNumber } })
              else e.target.value = String(program.starts[origin] ?? 0)
            }}
          />
        </label>
        <span className="muted">Klik baris untuk mengedit</span>
      </div>
      <div className="overflow-auto plan-scroll">
        <table className="index-grid">
          <thead>
            <tr>
              <th>Index</th>
              {keys.map((k) => (
                <th key={k}>{columns[k]}</th>
              ))}
              <th>Salin</th>
            </tr>
          </thead>
          <tbody>
            {program.rows.map((row, i) => (
              <tr key={i} data-active={i === index} onClick={() => setEdit(i)}>
                <td>
                  <button aria-label={'Edit indeks ' + i}>{String(i).padStart(3, '0')}</button>
                  {program.stop === i && <small> STOP</small>}
                </td>
                {keys.map((k) => (
                  <td key={k}>
                    {k === 'trigger' && row.trigger !== 'Motion' ? (
                      <>
                        {row.trigger}
                        <br />
                        <code>
                          {maskText(row.mask)} {row.logic}
                        </code>
                      </>
                    ) : k === 'fan' && !row.fan ? (
                      'OFF'
                    ) : (
                      row[k]
                    )}
                    {k === 'action' && row.action === 'JUMP TO' ? ' ' + row.jump : ''}
                    {k === 'delay' || k === 'brake' || k.startsWith('timer') ? ' ms' : ''}
                  </td>
                ))}
                <td onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => copyRow(row)}>Salin</button> ·{' '}
                  <button disabled={!copy} onClick={() => copy && patch(i, copy)}>
                    Tempel
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit !== null && (
        <RowEditor
          row={program.rows[edit]}
          index={edit}
          close={() => setEdit(null)}
          save={(row) => patch(edit, row)}
        />
      )}
    </>
  )
}
