import { selectFirmware } from './model'
import { selectPlan } from './model'
import { home } from './lcd'
import { odometry } from './hardware'
import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ChevronDown,
  Sun,
  Moon,
  UserRound,
  Maximize,
  Minimize,
  Plus,
  Minus,
  SlidersHorizontal,
  Route,
  Flag,
  ListTree,
  Download,
  Play,
  Pause,
  StepForward,
  RotateCcw,
  Timer,
  Cpu,
  Table2,
  Menu,
  Scan,
  Move,
  X,
  Check,
  type LucideIcon,
} from 'lucide-react'
import { Toaster, toast } from 'sonner'
import { Button, Modal, TabsContent, TabsList, TabsRoot, TabsTrigger } from './ui'
import { robotProfile, useLibrary, clamp, id, markers, WIDTH, HEIGHT, type Track } from './model'
import { useSurface } from './engine'
import { controller, useRobot } from './runtime'
import TrackCanvas from './TrackCanvas'
import { PlanTable, Robot, Sensors } from './Robot'
import Editor, { exportTrack } from './Editor'
import '@fontsource-variable/inter'
import '@fontsource/vt323/latin-400.css'
import './style.css'

type WindowName = 'upload' | 'calibrate' | 'Docs' | 'Komunitas' | 'Event Update' | 'Login' | null
const info = {
  Login: (
    <p>
      Anda menggunakan mode lokal. Lintasan dan plan disimpan di browser ini. Login akun belum tersedia pada
      versi latihan.
    </p>
  ),
  Komunitas: (
    <>
      <h3>Berbagi lintasan</h3>
      <p>
        Gunakan tombol unduh pada panel lintasan dan bagikan file .ichibot.json kepada tim. Anggota tim dapat
        membukanya melalui Upload Lintasan.
      </p>
    </>
  ),
  'Event Update': (
    <>
      <h3>Latihan kompetisi</h3>
      <p>Belum ada agenda baru. Pilih TechCup Season 1 untuk berlatih pada jalur merah atau biru.</p>
    </>
  ),
  Docs: (
    <>
      <h3>TechCup Season 1</h3>
      <p>
        Pilih jalur merah atau biru dan ST Start. Untuk enam checkpoint sampai finis, pilih P6 TechCup Finish
        LQR atau P7 TechCup Finish PID. Mode berganti otomatis dan setelan tiap slot dipertahankan. Hasil uji
        menggunakan setelan bawaan.
      </p>
      <p>
        P5 Start ke CP 01 hanya menguji sektor awal. Empat indeks memakai jarak, sudut, sensor, lalu encoder
        kiri. P4 menguji jarak 10 cm dan P3 menguji 250 hitungan timer. Gunakan P2 untuk mencoba 14 sensor
        tanpa program indeks. Rute panduan mengikuti lintasan tanpa kendali motor.
      </p>
      <h3>Mode latihan</h3>
      <p>
        Pilih lintasan, plan, dan posisi awal. Jalankan simulasi atau gunakan Langkah untuk maju 0,1 detik.
        Aktifkan Free Move untuk menempatkannya di titik lain.
      </p>
      <h3>Kalibrasi</h3>
      <p>
        Unggah gambar, PDF satu halaman, atau file .ichibot.json. Atur gambar terlebih dahulu, lalu letakkan
        start, checkpoint, dan finish. Arah 0° menghadap kanan, 90° ke bawah. Atur arah tiap checkpoint untuk
        mulai dari sana.
      </p>
      <h3>Keypad</h3>
      <p>
        ↑ ↓ memilih baris. + dan − mengubah nilai. OKL (Enter) memilih, OKR (Esc) kembali. Di layar utama,
        tahan OKR sampai Ready to go, lalu lepas untuk mulai. Tekan salah satu tombol OK untuk berhenti.
        Tombol Jeda mempertahankan posisi dan fase.
      </p>
      <h3>Plan indeks</h3>
      <p>
        Tekan OKL di SET PLAN. Pilih indeks dengan + atau −, kemudian tekan ↓ untuk mengedit. Tahan OKL di
        dalam indeks untuk menyalin, menyisipkan, menghapus atau mencerminkan instruksi. Di baris Stop, OKL
        mengganti fase akhir. Di Checkpoint, atur Run After ke indeks terakhir yang sudah selesai. With Action
        menjalankan aksi tambahan sebelum indeks berikutnya.
      </p>
      <p>
        i:000 berjalan langsung. Motion meneruskan tanpa sensor. Untuk If Line Sensor, OR memerlukan satu
        sensor terpilih, XOR (XR) memerlukan minimal satu di tiap sisi, dan EQUAL memerlukan pola persis.
        Brake mengerem, lalu motor bergerak sesuai L/R selama Delay. Timer A dan B memakai 2 ms per hitungan
        waktu. Speed B FREE bisa berakhir lebih awal ketika pemicu selanjutnya cocok. JUMP TO langsung menuju
        indeks tujuan.
      </p>
      <h3>Kontrol dan encoder</h3>
      <p>
        Pilih to MAIN MENU → HARDWARE → Run Control, lalu + untuk beralih antara PID dan LQR. Ubah slot di
        Setting dan pilih slot per indeks. Encoder menampilkan pulsa, jarak dan sudut. Motor DC → Test Now
        menguji roda tanpa memindahkan robot. ADVANCE mengatur Lost Line dan Plan Display. Pengaturan disimpan
        per lintasan.
      </p>
      <p>
        Ini simulasi latihan. Respons motor, PID/LQR dan ADC merupakan perkiraan. Fan dan Gripper hanya
        indikator. Import Excel menerima backup SIMULATOR dan file LFM. Pilih satu plan untuk disalin ke slot
        baru. Lihat{' '}
        <a
          className="underline"
          href="https://robotics.ichibot.id/docs/ultimate-5-max"
          target="_blank"
          rel="noreferrer"
        >
          panduan Ultimate 5 Max
        </a>{' '}
        untuk perangkat fisik.
      </p>
    </>
  ),
}
function Header({
  open,
  changeView,
  light,
  theme,
}: {
  open: (n: WindowName) => void
  changeView: (t: string) => void
  light: boolean
  theme: () => void
}) {
  const [mobile, setMobile] = useState(false)
  const [dropdown, setDropdown] = useState(false)
  const header = useRef<HTMLElement>(null)
  function close() {
    setMobile(false)
    setDropdown(false)
  }
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!header.current?.contains(e.target as Node)) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <header className="navbar" ref={header}>
      <div className="wrap nav-inner flex items-center justify-between">
        <div className="wordmark">
          <span className="mark">
            <b />
            <b />
            <b />
          </span>
          ICHIBOT
        </div>
        <nav className={mobile ? 'show' : ''}>
          <div className="relative">
            <button onClick={() => setDropdown(!dropdown)} aria-expanded={dropdown}>
              Produk &amp; Layanan <ChevronDown size={14} />
            </button>
            {dropdown && (
              <div className="popup">
                <button
                  onClick={() => {
                    changeView('robot')
                    close()
                  }}
                >
                  <Cpu size={16} />
                  Simulator robot
                </button>
                <button
                  onClick={() => {
                    changeView('plan')
                    close()
                  }}
                >
                  <Table2 size={16} />
                  Tabel plan
                </button>
                <button
                  onClick={() => {
                    open('upload')
                    close()
                  }}
                >
                  <Plus size={16} />
                  Upload lintasan
                </button>
              </div>
            )}
          </div>
          {(['Komunitas', 'Event Update', 'Docs'] as const).map((name) => (
            <button
              key={name}
              onClick={() => {
                open(name)
                close()
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Ganti tema" onClick={theme}>
            {light ? <Moon size={20} /> : <Sun size={20} />}
          </Button>
          <Button className="login" onClick={() => open('Login')}>
            <UserRound size={16} />
            LOGIN
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="Menu"
            onClick={() => setMobile(!mobile)}
          >
            {mobile ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
    </header>
  )
}
type Choice = { key: string; title: string; prefix?: string; thumb?: string }
function Picker({
  label,
  icon: Icon,
  options,
  value,
  select,
}: {
  label: string
  icon: LucideIcon
  options: Choice[]
  value: string
  select: (s: string) => void
}) {
  const [open, setOpen] = useState(false)
  const parent = useRef<HTMLDivElement>(null)
  const current = options.find((o) => o.key === value) ?? options[0]
  return (
    <div
      className="picker"
      ref={parent}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          setOpen(false)
          parent.current?.querySelector('button')?.focus()
        }
        if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.stopPropagation()
          e.preventDefault()
          setOpen(true)
          requestAnimationFrame(() => {
            const items = Array.from(parent.current!.querySelectorAll<HTMLButtonElement>('[role=menuitem]'))
            const i = items.indexOf(document.activeElement as HTMLButtonElement)
            items[(i + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length]?.focus()
          })
        }
      }}
    >
      <button
        className="pick-button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen(!open)}
      >
        <Icon size={20} />
        <span>
          <small>{label}</small>
          <strong>
            {current.prefix && <em>{current.prefix} </em>}
            {current.title}
          </strong>
        </span>
        <ChevronDown size={17} />
      </button>
      {open && (
        <div className="popup" role="menu">
          {options.map((o) => (
            <button
              role="menuitem"
              key={o.key}
              onClick={() => {
                select(o.key)
                setOpen(false)
              }}
            >
              {o.thumb && <img src={o.thumb} alt="" width={36} />}
              <span className="truncate">
                {o.prefix} {o.title}
              </span>
              {value === o.key && <Check className="ml-auto shrink-0" size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function Tool({
  label,
  children,
  onClick,
  active = false,
}: {
  label: string
  children: ReactNode
  onClick: () => void
  active?: boolean
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className={active ? 'active-tool' : ''}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}
function time(sec: number) {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  const ticks = Math.round(sec * 100)
  return pad(ticks / 6000) + ':' + pad((ticks / 100) % 60) + '.' + pad(ticks % 100)
}
function App() {
  const { tracks, active, status, save, select } = useLibrary()
  const track = tracks.find((t) => t.id === active)!
  const surface = useSurface(track)
  const controls = useMemo(() => controller(track, surface), [track, surface])
  const { sim, sensors, origin } = useRobot()
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem('lfm-theme') === 'light'
    } catch {
      return false
    }
  })
  const [view, setView] = useState('robot')
  const requestedTable = useRef(new URLSearchParams(location.search))
  useLayoutEffect(() => {
    if (status !== 'ready') return
    const params = requestedTable.current
    const legacy = params.get('chios') === '6'
    const lane = legacy ? params.get('lane') : null
    const number = Number(params.get('table') ?? (legacy ? 4 : 0))
    if (![1, 4].includes(number)) return
    requestedTable.current = new URLSearchParams()
    const id = lane === 'red' || lane === 'blue' ? 'techcup-' + lane : 'technowars'
    const target = tracks.find((t) => t.id === id)
    if (!target) return
    const i = target.plans.findIndex((p) => (target.lane ? p.chiosSixRace : p.number === number))
    if (i < 0) return
    const selected = selectPlan(target, i)
    save(legacy ? selectFirmware(selected, 6) : selected)
    if (!target.lane) {
      setView('plan')
      requestAnimationFrame(() => document.querySelector('.plan-table')?.scrollIntoView({ block: 'nearest' }))
    }
    const url = new URL(location.href)
    for (const key of ['table', 'chios', 'lane']) url.searchParams.delete(key)
    history.replaceState(null, '', url)
  }, [status, tracks, save])
  const [expanded, expand] = useState(false)
  const [dialog, setDialog] = useState<WindowName>(null)
  const [editing, setEditing] = useState<Track>()
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [rate, setRate] = useState(1)
  const program = track.plans[track.selectedPlan].program
  const [fine, setFine] = useState(false)
  const [free, setFree] = useState(false)
  const [full, setFull] = useState(false)
  const notifySave = useRef(false)
  const previousTrack = useRef('')
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    try {
      localStorage.setItem('lfm-theme', light ? 'light' : 'dark')
    } catch {
      /* Private browsing can disable storage. */
    }
  }, [light])
  useLayoutEffect(() => {
    controls.reset(
      program?.selectedCp !== undefined
        ? (track.checkpoints[program.selectedCp - 1]?.id ?? 'start')
        : track.id + ':' + track.selectedPlan === previousTrack.current
          ? useRobot.getState().origin
          : 'start',
    )
    previousTrack.current = track.id + ':' + track.selectedPlan
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setFree(false)
    useRobot.setState({ nav: home(), pressed: '' })
  }, [
    surface,
    track.id,
    track.selectedPlan,
    track.start,
    track.sensorConfig,
    program?.selectedCp,
    track.hardware.chios,
  ])
  const activeSteps = track.plans[track.selectedPlan].steps
  useLayoutEffect(() => {
    if (useRobot.getState().sim.elapsed === 0 && !useRobot.getState().sim.running) controls.reset()
  }, [activeSteps])
  useLayoutEffect(() => {
    if (program) controls.reset()
  }, [program])
  useLayoutEffect(() => {
    const current = useRobot.getState().sim
    if (current.routeOffset !== null) return
    const updated = { ...current }
    odometry(updated, track.hardware, 0, 0)
    controls.publish(updated)
  }, [track.hardware])
  useEffect(() => {
    if (status === 'error')
      toast.error('Penyimpanan lokal gagal. Ekspor lintasan untuk menyimpan salinan.', { duration: 9000 })
    if (status === 'ready' && notifySave.current) {
      toast.success('Lintasan tersimpan di browser')
      notifySave.current = false
    }
  }, [status, dialog])
  useEffect(() => {
    if (!sim.running) return
    setFree(false)
    let frame = 0
    let last = performance.now()
    function render(now: number) {
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      if (dt > 0 && useRobot.getState().sim.running) controls.tick(dt * rate)
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => cancelAnimationFrame(frame)
  }, [controls, sim.running, rate])
  useEffect(() => {
    function sync() {
      setFull(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
      else setFull(!full)
    } catch {
      setFull(!full)
    }
  }
  function show(name: WindowName) {
    if (sim.running) controls.toggle()
    if (name === 'calibrate' && surface) {
      setEditing(
        track.builtin
          ? {
              ...track,
              id: id(),
              name: track.name + ' Salinan',
              builtin: false,
              createdAt: new Date().toISOString(),
              imageDataUrl: track.imageDataUrl || surface.canvas.toDataURL(),
            }
          : track,
      )
    }
    setDialog(name)
  }
  function close() {
    notifySave.current = useLibrary.getState().status === 'saving'
    setDialog(null)
  }
  function updateZoom(z: number) {
    setZoom(clamp(z, 1, 3))
    const limit = Math.max(0, z - 1) / 2
    setPan((old) => ({
      x: clamp(old.x, -WIDTH * limit, WIDTH * limit),
      y: clamp(old.y, -HEIGHT * limit, HEIGHT * limit),
    }))
  }
  function nudge(move: number, turn: number) {
    const angle = (sim.pose.heading * Math.PI) / 180
    const distance = move * (fine ? 1 : 8)
    const yaw = (turn * (fine ? 1 : 10) * Math.PI) / 180
    const measured = { ...sim }
    odometry(
      measured,
      track.hardware,
      distance * track.mmPerPx + yaw * 84,
      distance * track.mmPerPx - yaw * 84,
    )
    controls.publish({
      ...measured,
      running: false,
      routeOffset: null,
      status: 'Jeda',
      visited: [],
      pose: {
        x: clamp(sim.pose.x + distance * Math.cos(angle), 0, WIDTH - 1),
        y: clamp(sim.pose.y + distance * Math.sin(angle), 0, HEIGHT - 1),
        heading: (sim.pose.heading + turn * (fine ? 1 : 10) + 360) % 360,
      },
    })
  }
  function keypad(key: string, held?: boolean) {
    const command = controls.press(key, held)
    if (command === 'calibrate') show('calibrate')
    if (command === 'plan') setView('plan')
    if (command === 'sensor') {
      if (sim.running) controls.toggle()
      setFree(true)
    }
  }
  const origins = markers(track).filter((p) => p.id !== 'finish')
  if (status === 'loading') return <main className="p-8">Membuka lintasan…</main>
  return (
    <div className={full ? 'app full' : 'app'}>
      <Toaster theme={light ? 'light' : 'dark'} richColors position="top-center" />
      {!full && <Header open={show} changeView={setView} theme={() => setLight(!light)} light={light} />}
      <main className="wrap">
        <section className="bar panel">
          <Picker
            label="LINTASAN"
            icon={Route}
            value={track.id}
            options={tracks.map((t) => ({ key: t.id, title: t.name, thumb: t.thumbnail }))}
            select={select}
          />
          <Button variant="outline" className="upload" onClick={() => show('upload')}>
            <Plus size={17} />
            Upload Lintasan
          </Button>
          <Picker
            label="PLAN"
            icon={ListTree}
            value={String(track.selectedPlan)}
            options={track.plans.map((p, i) => ({ key: String(i), prefix: 'P' + p.number, title: p.name }))}
            select={(key) => save(selectPlan(track, Number(key)))}
          />
          <Picker
            label="MULAI DARI"
            icon={Flag}
            value={origin}
            options={origins.map((p, i) => ({ key: p.id, prefix: i ? undefined : 'ST', title: p.name }))}
            select={(key) => {
              if (program?.selectedCp !== undefined) {
                const selectedCp = origins.findIndex((p) => p.id === key)
                save({
                  ...track,
                  plans: track.plans.map((p, i) =>
                    i === track.selectedPlan ? { ...p, program: { ...program, selectedCp } } : p,
                  ),
                })
              }
              controls.reset(key)
            }}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'}
            onClick={fullscreen}
          >
            {full ? <Minimize size={19} /> : <Maximize size={19} />}
          </Button>
        </section>
        <div className={'workspace ' + view + (view === 'plan' && expanded ? ' wide-table' : '')}>
          <section className="panel map-panel">
            <div className="map-title flex items-center">
              <select
                className="chios-version"
                aria-label="Versi Chios"
                disabled={sim.running}
                value={track.hardware.chios ?? 8}
                onChange={(e) => {
                  const updated = selectFirmware(track, e.target.value === '6' ? 6 : 8)
                  const { hardware } = updated
                  save(updated)
                  toast.success(
                    hardware.chios === 6
                      ? 'Chios 6.4.7 · PID aktif untuk lintasan ini'
                      : 'Chios 8.5.2 · ' + hardware.mode,
                  )
                }}
              >
                <option value="6">Chios 6.4.7 · PID</option>
                <option value="8">Chios 8.5.2</option>
              </select>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto"
                disabled={!surface}
                onClick={() => show('calibrate')}
              >
                <SlidersHorizontal size={15} />
                Kalibrasi
              </Button>
              <span className="divider" />
              <Tool label="Ekspor .ichibot.json" onClick={() => surface && exportTrack(track, surface)}>
                <Download size={17} />
              </Tool>
            </div>
            <div className={track.id === 'technowars' ? 'paper portrait' : 'paper'}>
              {surface && (
                <TrackCanvas
                  surface={surface}
                  track={track}
                  pose={sim.pose}
                  sensors={sensors}
                  visited={sim.visited}
                  trail={sim.trail}
                  zoom={zoom}
                  pan={
                    track.lane && sim.running && zoom > 1
                      ? {
                          x: clamp(
                            (WIDTH / 2 - sim.pose.x) * zoom,
                            (-WIDTH * (zoom - 1)) / 2,
                            (WIDTH * (zoom - 1)) / 2,
                          ),
                          y: clamp(
                            (HEIGHT / 2 - sim.pose.y) * zoom,
                            (-HEIGHT * (zoom - 1)) / 2,
                            (HEIGHT * (zoom - 1)) / 2,
                          ),
                        }
                      : pan
                  }
                  onPan={
                    !free && zoom > 1
                      ? (dx, dy) =>
                          setPan((old) => ({
                            x: clamp(old.x + dx, (-WIDTH * (zoom - 1)) / 2, (WIDTH * (zoom - 1)) / 2),
                            y: clamp(old.y + dy, (-HEIGHT * (zoom - 1)) / 2, (HEIGHT * (zoom - 1)) / 2),
                          }))
                      : undefined
                  }
                  onPlace={
                    free
                      ? (x, y) =>
                          controls.publish({
                            ...sim,
                            routeOffset: null,
                            pose: { ...sim.pose, x, y },
                            running: false,
                            status: 'Jeda',
                            visited: [],
                          })
                      : undefined
                  }
                />
              )}
              {sim.phase === 'Stop' && (
                <div className="stop-result">
                  <small>ROBOT STOP AT</small>
                  <strong>{sim.elapsed.toFixed(2)} s</strong>P{track.plans[sim.activePlan]?.number} · I:
                  {String(program ? sim.lastIndex : sim.index).padStart(3, '0')}
                  <span style={{ color: sim.status === 'Selesai' ? '#39e8ac' : '#ff7988' }}>
                    {sim.status === 'Selesai' ? 'Plan selesai' : sim.status}
                  </span>
                </div>
              )}
              {track.lane && zoom === 1 && (
                <div className="lane-info">
                  <strong>
                    <i className={track.lane} />
                    TechCup Season 1
                  </strong>
                  <span>6 m × 2,5 m</span>
                </div>
              )}
              {track.lane && zoom === 1 && (
                <div className="lane-stats">
                  <span>
                    Posisi X <b>{(sim.pose.x * 0.75).toFixed(1)} cm</b>
                  </span>
                  <span>
                    Posisi Y <b>{((sim.pose.y - HEIGHT / 2) * 0.75 + 125).toFixed(1)} cm</b>
                  </span>
                  <span>
                    Arah <b>{Math.round((sim.pose.heading + 360) % 360)}°</b>
                  </span>
                </div>
              )}

              {free && (
                <div className="free-hint">
                  Klik atau seret ·{' '}
                  <input
                    aria-label="Arah robot"
                    type="range"
                    min={0}
                    max={359}
                    value={(sim.pose.heading + 360) % 360}
                    onChange={(e) =>
                      controls.publish({
                        ...sim,
                        routeOffset: null,
                        pose: { ...sim.pose, heading: e.target.valueAsNumber },
                      })
                    }
                  />
                </div>
              )}
            </div>
            <div
              className="transport"
              onClick={(e) => {
                if (e.detail && document.activeElement instanceof HTMLButtonElement)
                  document.activeElement.blur()
              }}
            >
              <Button
                disabled={!surface}
                onClick={() => {
                  controls.toggle()
                  setFree(false)
                }}
              >
                {sim.running ? (
                  <Pause size={16} fill="currentColor" />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
                {sim.running ? 'Jeda' : 'Jalankan'}
              </Button>
              <Tool
                label="Langkah"
                onClick={() => {
                  setFree(false)
                  controls.tick(0.1, true)
                }}
              >
                <StepForward />
              </Tool>
              <Button
                variant="ghost"
                aria-label="Reset"
                onClick={() => {
                  controls.reset()
                  setFree(false)
                }}
              >
                <RotateCcw /> Reset
              </Button>
              <span className="divider" />
              <Button
                variant="ghost"
                className={free ? 'active-tool' : ''}
                aria-pressed={free}
                onClick={() => {
                  if (sim.running) controls.toggle()
                  setFree(!free)
                }}
              >
                <Move /> Free Move
              </Button>
            </div>
            {free && (
              <div className="manual">
                <button onClick={() => nudge(1, 0)}>↑ Maju</button>
                <button onClick={() => nudge(-1, 0)}>↓ Mundur</button>
                <button onClick={() => nudge(0, -1)}>↶ Kiri</button>
                <button onClick={() => nudge(0, 1)}>↷ Kanan</button>
                <label>
                  <input type="checkbox" checked={fine} onChange={(e) => setFine(e.target.checked)} /> Halus
                </label>
              </div>
            )}
            <div className="play-options">
              <div>
                <span>Kecepatan</span>
                {[0.1, 0.25, 0.5, 1, 2].map((v) => (
                  <button type="button" key={v} aria-pressed={rate === v} onClick={() => setRate(v)}>
                    {v}×
                  </button>
                ))}
              </div>
              <div>
                <span>Zoom</span>
                <Tool label="Perkecil" onClick={() => updateZoom(zoom - 0.25)}>
                  <Minus />
                </Tool>
                <input
                  aria-label="Zoom"
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => updateZoom(e.target.valueAsNumber)}
                />
                <Tool label="Perbesar" onClick={() => updateZoom(zoom + 0.25)}>
                  <Plus />
                </Tool>
                <button className="flex items-center gap-1" onClick={() => updateZoom(1)}>
                  <Scan size={14} /> Fit
                </button>
              </div>
            </div>
            <div className="telemetry">
              <span>
                <Timer size={14} /> Waktu <b>{time(sim.elapsed)}</b>
              </span>
              <span>
                Index <b>i:{String(sim.index).padStart(3, '0')}</b>
              </span>
              <span>
                Fase <b>{sim.running && program && !sim.motorTest ? sim.phase : sim.status}</b>
              </span>
              {program && sim.elapsed > 0 && (
                <span>
                  Fan <b>{sim.fan ? sim.fan + 's' : 'OFF'}</b> · <b>{sim.gripper}</b>
                </span>
              )}
            </div>
            {sim.routeOffset === null && (
              <div className="telemetry odo">
                <span>
                  {track.hardware.mode} · P{track.plans[sim.activePlan]?.number}
                </span>
                <span>
                  Enc L/R{' '}
                  <b>
                    {Math.round(sim.encL)} / {Math.round(sim.encR)}
                  </b>
                </span>
                <span>
                  Odo{' '}
                  <b>
                    {sim.odo.toFixed(1)} mm · {sim.angle.toFixed(1)}°
                  </b>
                </span>
              </div>
            )}
          </section>
          <section className="panel monitor">
            <Sensors />
            <TabsRoot value={view} onValueChange={setView} className="views">
              <div className="view-bar">
                <span className="view-title">Tampilan</span>
                <TabsList className="tabs" aria-label="Tampilan">
                  <TabsTrigger
                    onClick={(e) => {
                      if (e.detail) e.currentTarget.blur()
                    }}
                    value="robot"
                  >
                    <Cpu size={17} />
                    Layar robot
                  </TabsTrigger>
                  <TabsTrigger
                    onClick={(e) => {
                      if (e.detail) e.currentTarget.blur()
                    }}
                    value="plan"
                  >
                    <Table2 size={17} />
                    Tabel plan
                  </TabsTrigger>
                </TabsList>
                {view === 'plan' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="expand-table"
                    aria-label={expanded ? 'Tampilkan lintasan' : 'Perlebar tabel'}
                    onClick={() => expand(!expanded)}
                  >
                    {expanded ? <Minimize size={16} /> : <Maximize size={16} />}
                    <span>{expanded ? 'Tampilkan lintasan' : 'Perlebar tabel'}</span>
                  </Button>
                ) : (
                  <span className="model-name">{robotProfile.name}</span>
                )}
              </div>
              <TabsContent value="robot" className="robot-view">
                <Robot track={track} press={keypad} />
              </TabsContent>
              <TabsContent value="plan">
                <PlanTable key={track.id} track={track} />
              </TabsContent>
            </TabsRoot>
          </section>
        </div>
      </main>
      {(dialog === 'upload' || dialog === 'calibrate') && (
        <Editor close={close} existing={dialog === 'calibrate' ? editing : undefined} />
      )}
      {dialog && dialog !== 'upload' && dialog !== 'calibrate' && (
        <Modal title={dialog} close={close}>
          <div className="info">{info[dialog]}</div>
        </Modal>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
