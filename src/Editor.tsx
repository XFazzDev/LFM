import { referencePlan } from './backup'
import { useRef, useState } from 'react'
import { UploadCloud, Trash2, RotateCcw, Save, Crosshair, Hand, Flag, MapPin } from 'lucide-react'
import { toast } from 'sonner'
import {
  blankTrack,
  robotProfile,
  importTrack,
  id,
  clamp,
  LIMIT,
  markers,
  type Point,
  newStep,
  useLibrary,
  WIDTH,
  HEIGHT,
  type Track,
} from './model'
import { decodeImage, rasterize, sample, useSurface, type Surface } from './engine'
import TrackCanvas from './TrackCanvas'
import { Button, Modal } from './ui'

export function exportTrack(track: Track, surface: Surface) {
  const { builtin, thumbnail, ...data } = track
  const imageDataUrl = track.imageDataUrl || surface.canvas.toDataURL()
  const file = new Blob([JSON.stringify({ ...data, robot: robotProfile.name, imageDataUrl })], {
    type: 'application/json',
  })
  if (file.size > LIMIT) return toast.error('Ekspor melebihi 10 MB. Kurangi ukuran gambar.')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = track.name.replace(/[^a-z0-9_-]+/gi, '-') + '.ichibot.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function Slider({
  label,
  value,
  min,
  max,
  change,
  unit = '',
  step = 1,
}: {
  label: string
  value: number
  min: number
  max: number
  change: (v: number) => void
  unit?: string
  step?: number
}) {
  return (
    <label className="slider">
      <span>
        {label}{' '}
        <b>
          {Number(value.toFixed(2))}
          {unit}
        </b>
      </span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(e.target.valueAsNumber)}
      />
    </label>
  )
}
type Props = { close: () => void; existing?: Track }
export default function Editor({ close, existing }: Props) {
  const [draft, setDraft] = useState(existing)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  async function upload(file?: File) {
    if (!file || busy) return
    if (file.size > LIMIT) return toast.error('Ukuran file maksimal 10 MB.')
    if (!/\.(png|jpe?g|webp|svg|json|pdf)$/i.test(file.name))
      return toast.error('Format file tidak didukung.')
    setBusy(true)
    try {
      let track: Track
      if (/\.json$/i.test(file.name)) {
        track = importTrack(JSON.parse(await file.text()))
        if (track.imageDataUrl.startsWith('data:image/svg'))
          track.imageDataUrl = await rasterize(track.imageDataUrl)
        else await decodeImage(track.imageDataUrl)
      } else if (/\.pdf$/i.test(file.name)) {
        const { readSheet } = await import('./pdf')
        track = blankTrack(await readSheet(file), file.name.slice(0, -4).slice(0, 80))
      } else {
        const url = URL.createObjectURL(file)
        try {
          track = blankTrack(await rasterize(url), file.name.replace(/\.[^.]+$/, '').slice(0, 80))
        } finally {
          URL.revokeObjectURL(url)
        }
      }
      setDraft(track)
      toast.success('Lintasan berhasil dimuat')
    } catch (e) {
      toast.error(
        e instanceof SyntaxError
          ? 'Isi JSON tidak valid.'
          : e instanceof Error
            ? e.message
            : 'Gagal memuat file.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal wide={!!draft} title={draft ? 'Kalibrasi lintasan' : 'Upload lintasan'} close={close}>
      {draft ? (
        <Calibration original={draft} close={close} />
      ) : (
        <div className="p-5">
          <input
            className="hidden"
            ref={input}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.svg,.json,.pdf"
            onChange={(e) => {
              upload(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button
            className="drop"
            disabled={busy}
            onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              upload(e.dataTransfer.files[0])
            }}
          >
            <UploadCloud size={38} className="text-sky-400" />
            <strong>{busy ? 'Memproses…' : 'Pilih file atau tarik ke sini'}</strong>
            <span className="muted text-xs">
              PNG, JPG, WEBP, SVG, PDF (halaman 1) atau JSON · Maks. 10 MB
            </span>
          </button>
        </div>
      )}
    </Modal>
  )
}
const tools = [
  { label: 'Geser', icon: Hand },
  { label: 'Set Start', icon: Crosshair },
  { label: 'Checkpoint', icon: MapPin },
  { label: 'Set Finish', icon: Flag },
]
function Calibration({ original, close }: { original: Track; close: () => void }) {
  const [track, setTrack] = useState(original)
  const [tool, setTool] = useState(original.plans.length ? 0 : 1)
  const [confirm, setConfirm] = useState(false)
  const [startPlaced, setStartPlaced] = useState(original.plans.length > 0)
  const surface = useSurface(track)
  const { processing: p, sensorConfig: config } = track
  const sensors = surface ? sample(surface, track.start, config) : []
  function patch(data: Partial<Track>) {
    setTrack((t) => ({ ...t, ...data }))
  }
  function process(data: Partial<Track['processing']>) {
    setTrack((t) => {
      const prev = t.processing
      const next = { ...prev, ...data }
      const angle = next.rotation - prev.rotation
      const ratio = next.scale / prev.scale
      const cos = Math.cos((angle * Math.PI) / 180) * ratio
      const sin = Math.sin((angle * Math.PI) / 180) * ratio
      // Markers live in canvas coordinates. Apply only the change in image transform.
      function move<T extends Point>(point: T) {
        const dx = point.x - WIDTH / 2 - prev.offsetX
        const dy = point.y - HEIGHT / 2 - prev.offsetY
        return {
          ...point,
          x: WIDTH / 2 + next.offsetX + dx * cos - dy * sin,
          y: HEIGHT / 2 + next.offsetY + dx * sin + dy * cos,
          heading: (point.heading + angle + 720) % 360,
        }
      }
      return {
        ...t,
        lane: undefined,
        processing: next,
        start: startPlaced ? move(t.start) : t.start,
        finish: t.finish && move(t.finish),
        checkpoints: t.checkpoints.map(move),
      }
    })
  }
  function place(x: number, y: number) {
    if (tool === 1) {
      patch({ lane: undefined, start: { ...track.start, x, y } })
      setStartPlaced(true)
    }
    if (tool === 3) patch({ lane: undefined, finish: { x, y, heading: 0 } })
    if (tool === 2) {
      if (track.checkpoints.length >= 100) return toast.error('Maksimal 100 checkpoint.')
      patch({
        checkpoints: [
          ...track.checkpoints,
          {
            id: id(),
            name: 'CP ' + String(track.checkpoints.length + 1).padStart(2, '0'),
            x,
            y,
            heading: track.start.heading,
          },
        ],
      })
    }
  }
  function save() {
    if (!surface) return
    if (!track.name.trim() || track.checkpoints.some((c) => !c.name.trim()))
      return toast.error('Lengkapi nama lintasan dan checkpoint.')
    if (!startPlaced) return toast.error('Klik Set Start, lalu pilih titik pada lintasan.')
    if (markers(track).some((m) => m.x < 0 || m.x > WIDTH - 1 || m.y < 0 || m.y > HEIGHT - 1)) {
      return toast.error('Ada marker di luar kanvas. Perkecil skala atau atur ulang posisi.')
    }
    const thumb = document.createElement('canvas')
    thumb.width = 120
    thumb.height = 96
    thumb.getContext('2d')!.drawImage(surface.canvas, 0, 0, 120, 96)
    const plans = track.plans.length
      ? track.plans.map((plan) => {
          if (plan.program) return plan
          const steps = plan.steps.filter(
            (s) =>
              s.checkpoint === 'start' ||
              (s.checkpoint === 'finish' && track.finish) ||
              track.checkpoints.some((c) => c.id === s.checkpoint),
          )
          for (const cp of track.checkpoints) {
            if (!original.checkpoints.some((c) => c.id === cp.id)) steps.push(newStep(cp.id, steps.length))
          }
          if (!original.finish && track.finish) steps.push(newStep('finish', steps.length))
          return { ...plan, steps }
        })
      : [
          referencePlan(
            1,
            track.checkpoints.map((c) => c.id),
          ),
        ]
    if (original.lane && !track.lane) {
      const guide = plans.findIndex((p) => p.guide)
      if (guide >= 0) plans[guide] = { ...plans[guide], name: 'Latihan manual' }
    }
    useLibrary.getState().save({ ...track, plans, name: track.name.trim(), thumbnail: thumb.toDataURL() })
    close()
  }
  function crop() {
    if (!surface) return
    let left = WIDTH,
      right = 0,
      top = HEIGHT,
      bottom = 0
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++) {
        if (surface.pixels[4 * (y * WIDTH + x)] !== 0) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    if (left > right) return toast.error('Garis belum terdeteksi.')
    const scale = clamp(
      p.scale * Math.min((WIDTH - 70) / (right - left + 1), (HEIGHT - 70) / (bottom - top + 1)),
      0.1,
      5,
    )
    process({
      scale,
      offsetX: clamp(((p.offsetX + (WIDTH - left - right) / 2) * scale) / p.scale, -WIDTH, WIDTH),
      offsetY: clamp(((p.offsetY + (HEIGHT - top - bottom) / 2) * scale) / p.scale, -HEIGHT, HEIGHT),
    })
  }
  return (
    <>
      <div className="editor">
        <div>
          <div className="flex flex-wrap gap-2 mb-3">
            {tools.map(({ label, icon: Icon }, i) => (
              <Button
                key={label}
                size="sm"
                variant={tool === i ? 'blue' : 'outline'}
                onClick={() => setTool(i)}
              >
                <Icon size={14} />
                {label}
              </Button>
            ))}
          </div>
          <TrackCanvas
            track={track}
            surface={surface}
            sensors={sensors}
            pose={track.start}
            editing
            onPlace={tool ? place : undefined}
            onPan={
              !tool
                ? (dx, dy) =>
                    process({
                      offsetX: clamp(p.offsetX + dx, -WIDTH, WIDTH),
                      offsetY: clamp(p.offsetY + dy, -HEIGHT, HEIGHT),
                    })
                : undefined
            }
          />
          <div className="mt-3 text-xs muted flex flex-wrap justify-between gap-2">
            <span>
              {tool
                ? 'Klik kanvas untuk menempatkan ' + ['', 'start', 'checkpoint', 'finish'][tool]
                : 'Seret gambar untuk menyesuaikan posisi'}
            </span>
            <span>{sensors.filter((s) => s.active).length}/14 sensor aktif</span>
          </div>
        </div>
        <div className="settings">
          <label>
            Nama lintasan
            <input value={track.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
          </label>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={crop}>
              Auto-crop
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => process({ offsetX: 0, offsetY: 0, rotation: 0, scale: 1 })}
            >
              <RotateCcw size={13} />
              Reset posisi
            </Button>
          </div>
          <Slider
            label="Threshold"
            value={p.threshold}
            min={0}
            max={255}
            change={(threshold) => process({ threshold })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={p.invert}
              onChange={(e) => process({ invert: e.target.checked })}
            />
            Invert warna
          </label>
          <Slider
            label="Skala"
            value={p.scale}
            min={0.1}
            max={5}
            step={0.01}
            unit="×"
            change={(scale) => process({ scale })}
          />
          <Slider
            label="Rotasi"
            value={p.rotation}
            min={0}
            max={360}
            unit="°"
            change={(rotation) => process({ rotation })}
          />
          <div className="grid grid-cols-2 gap-3">
            {(['offsetX', 'offsetY'] as const).map((key, i) => (
              <Slider
                key={key}
                label={'Offset ' + (i ? 'Y' : 'X')}
                value={p[key]}
                min={i ? -HEIGHT : -WIDTH}
                max={i ? HEIGHT : WIDTH}
                change={(v) => process({ [key]: v })}
              />
            ))}
          </div>
          <h3>Marker lintasan</h3>
          <Slider
            label="Arah start"
            value={Math.round(track.start.heading + 360) % 360}
            min={0}
            max={359}
            unit="°"
            change={(heading) => patch({ lane: undefined, start: { ...track.start, heading } })}
          />
          {track.checkpoints.map((cp, i) => (
            <div className="flex gap-2 items-center" key={cp.id}>
              <input
                aria-label={'Nama checkpoint ' + (i + 1)}
                value={cp.name}
                maxLength={80}
                onChange={(e) =>
                  patch({
                    checkpoints: track.checkpoints.map((c) =>
                      c === cp ? { ...cp, name: e.target.value } : c,
                    ),
                  })
                }
              />
              <input
                type="number"
                aria-label={'Arah checkpoint ' + (i + 1)}
                className="max-w-20"
                value={Math.round(cp.heading)}
                onChange={(e) =>
                  patch({
                    checkpoints: track.checkpoints.map((c) =>
                      c === cp ? { ...cp, heading: clamp(Number(e.target.value), -360, 360) } : c,
                    ),
                  })
                }
              />
              <button
                aria-label={'Hapus ' + cp.name}
                onClick={() => patch({ checkpoints: track.checkpoints.filter((c) => c !== cp) })}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {track.finish && (
            <button
              className="flex gap-2 items-center"
              onClick={() => patch({ lane: undefined, finish: null })}
            >
              <Trash2 size={14} />
              Hapus finish
            </button>
          )}
          <h3>Kalibrasi sensor</h3>
          <Slider
            label="Skala fisik"
            min={0.1}
            max={100}
            step={0.1}
            value={track.mmPerPx}
            unit=" mm/px"
            change={(v) => patch({ mmPerPx: v })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!config.curved}
              onChange={(e) => patch({ sensorConfig: { ...config, curved: e.target.checked } })}
            />{' '}
            Susunan lengkung Ultimate 5 Max
          </label>
          {(
            [
              ['spacingPx', 'Jarak sensor', 1, 20],
              ['widthPx', 'Lebar sensor', 1, 12],
              ['centerPx', 'Titik tengah', -60, 60],
              ['forwardPx', 'Jarak depan', 0, 80],
            ] as const
          ).map(([key, label, min, max]) => (
            <Slider
              key={key}
              label={label}
              value={config[key]}
              step={key === 'spacingPx' ? 0.5 : 1}
              min={min}
              max={max}
              unit=" px"
              change={(v) => patch({ sensorConfig: { ...config, [key]: v } })}
            />
          ))}
        </div>
      </div>
      <div className="modal-actions flex items-center justify-end flex-wrap gap-2">
        {useLibrary.getState().tracks.some((t) => t.id === track.id) && (
          <Button
            className="mr-auto text-rose-400"
            variant="ghost"
            onClick={() => {
              if (!confirm) return setConfirm(true)
              useLibrary.getState().remove(track.id)
              close()
            }}
          >
            <Trash2 size={16} />
            {confirm ? 'Ya, hapus lintasan' : 'Hapus'}
          </Button>
        )}
        <Button variant="outline" onClick={close}>
          Batal
        </Button>
        <Button disabled={!surface} onClick={save}>
          <Save size={16} />
          Simpan lintasan
        </Button>
      </div>
    </>
  )
}
