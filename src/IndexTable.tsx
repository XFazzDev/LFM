import { useState } from 'react'
import { Button, Modal } from './ui'
import {
  logic,
  triggers,
  delays,
  timers,
  stops,
  pattern,
  changeAction,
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
  modeB: 'Mode B',
  slot: 'Slot',
  cal: 'CAL',
}
const keys = Object.keys(columns) as (keyof typeof columns)[]
const options = {
  trigger: triggers,
  delayUnit: delays,
  unitA: timers,
  unitB: timers,
  modeB: ['LOCK', 'FREE'],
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
  jumpPlan: [0, 99],
  slot: [1, 5],
  cal: [0, 4],
  threshold: [0, 4095],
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
        <select
          value={draft[key]}
          onChange={(e) =>
            set({
              ...draft,
              ...(key === 'action'
                ? changeAction(e.target.value as Instruction['action'])
                : { [key]: e.target.value }),
            })
          }
        >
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
        {draft.action === 'JUMP TO' && (
          <>
            {numeric('jumpPlan', 'Plan tujuan (0 = aktif)')}
            {numeric('jump', 'Indeks tujuan')}
          </>
        )}
        {draft.trigger.startsWith('A') && numeric('threshold', 'Ambang ADC (simulasi)')}
        {draft.trigger === 'If Line Sensor' && (
          <>
            {choice('logic', 'Logika')}
            <label>
              Pola sensor
              <select
                value={patterns.indexOf(draft.mask)}
                onChange={(e) => set({ ...draft, ...pattern(Number(e.target.value)) })}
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
        {numeric('brake', 'Brake (ms)')}
        {numeric('fan', 'Fan (s)')}
        {numeric('left', 'Left')}
        {numeric('right', 'Right')}
        {numeric('delay', 'Delay')}
        {choice('delayUnit', 'Satuan Delay')}
        {numeric('speedA', 'Speed A')}
        {numeric('speedB', 'Speed B')}
        {numeric('timerA', 'Timer A')}
        {choice('unitA', 'Satuan A')}
        {numeric('timerB', 'Timer B')}
        {choice('unitB', 'Satuan B')}
        {choice('modeB', 'Mode B')}
        {numeric('slot', 'Slot kontrol (1–5)')}
        {numeric('cal', 'CAL (0–4)')}
        <small className="muted">Timer A/B · 1 angka = 2 ms. Delay · 1 angka = 1 ms.</small>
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
          Step
          <select
            value={program.stopPhase}
            onChange={(e) => change({ ...program, stopPhase: e.target.value as Program['stopPhase'] })}
          >
            {stops.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          V{' '}
          <input
            type="number"
            min={0}
            max={255}
            key={'v' + program.defaultSpeed}
            defaultValue={program.defaultSpeed ?? 80}
            onBlur={(e) => {
              if (e.target.validity.valid && e.target.value)
                change({ ...program, defaultSpeed: e.target.valueAsNumber })
              else e.target.value = String(program.defaultSpeed ?? 80)
            }}
          />
        </label>
        {origin !== 'start' && (
          <label>
            {markers(track).find((m) => m.id === origin)?.name} · Run After{' '}
            <input
              type="number"
              min={0}
              max={149}
              key={origin + program.starts[origin]}
              defaultValue={Math.max(0, (program.starts[origin] ?? 1) - 1)}
              onBlur={(e) => {
                if (e.target.validity.valid && e.target.value)
                  change({ ...program, starts: { ...program.starts, [origin]: e.target.valueAsNumber + 1 } })
              }}
            />
          </label>
        )}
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
                    {k === 'trigger' && row.trigger === 'If Line Sensor' ? (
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
                    {k === 'action' && row.action === 'JUMP TO'
                      ? ' ' + (row.jumpPlan ? 'P' + row.jumpPlan + ' ' : '') + 'i' + row.jump
                      : ''}
                    {k === 'trigger' && row.trigger.startsWith('A') ? ' ' + row.threshold : ''}
                    {k === 'brake'
                      ? ' ms'
                      : k === 'delay'
                        ? ' ' + row.delayUnit
                        : k === 'timerA' || k === 'timerB'
                          ? ' ' +
                            { ms: '×2 ms', cm: 'cm', encL: 'encL', encR: 'encR' }[
                              k === 'timerA' ? row.unitA : row.unitB
                            ]
                          : ''}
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
