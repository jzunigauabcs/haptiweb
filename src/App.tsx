import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject, TouchEvent as ReactTouchEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Fingerprint,
  Hand,
  Lock,
  MessageCircle,
  Mic,
  PartyPopper,
  Phone,
  PhoneOff,
  Pointer,
  Sparkles,
} from 'lucide-react'
import ReloadPrompt from './ReloadPrompt'

// ---------------------------------------------------------------------------
// Motor de feedback multisensorial (Degradación Elegante)
// ---------------------------------------------------------------------------

type FeedbackKind = 'success' | 'error' | 'progress'

let sharedAudioContext: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  const AudioContextClass =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextClass) return null

  try {
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioContextClass()
    }
    if (sharedAudioContext.state === 'suspended') {
      void sharedAudioContext.resume()
    }
    return sharedAudioContext
  } catch {
    return null
  }
}

function playTone(frequency: number, durationMs: number, volume: number, type: OscillatorType) {
  const ctx = getAudioContext()
  if (!ctx) return

  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(volume, ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start()
  oscillator.stop(ctx.currentTime + durationMs / 1000)
}

// Sonidos esqueumórficos sintetizados matemáticamente (sin archivos .mp3 externos)
function playSuccessClick() {
  playTone(920, 35, 0.2, 'square')
}

function playErrorBuzz() {
  playTone(150, 120, 0.22, 'sawtooth')
  window.setTimeout(() => playTone(130, 140, 0.22, 'sawtooth'), 130)
}

function playProgressTick() {
  playTone(600, 12, 0.035, 'sine')
}

/**
 * Custom hook centralizado de feedback multisensorial (Degradación Elegante).
 * Android/Chrome -> Vibration API. iOS/Safari (sin soporte) -> Web Audio API sintetizada.
 */
function useFeedback() {
  return useCallback((kind: FeedbackKind) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      switch (kind) {
        case 'success':
          navigator.vibrate(50)
          break
        case 'error':
          navigator.vibrate([100, 50, 100])
          break
        case 'progress':
          navigator.vibrate(10)
          break
      }
      return
    }

    switch (kind) {
      case 'success':
        playSuccessClick()
        break
      case 'error':
        playErrorBuzz()
        break
      case 'progress':
        playProgressTick()
        break
    }
  }, [])
}

// ---------------------------------------------------------------------------
// Retroalimentación visual: ripple / hundimiento
// ---------------------------------------------------------------------------

interface Ripple {
  id: number
  x: number
  y: number
  tone: 'success' | 'error'
}

function useRipples() {
  const [ripples, setRipples] = useState<Ripple[]>([])
  const nextId = useRef(0)

  const addRipple = useCallback((x: number, y: number, tone: 'success' | 'error') => {
    const id = nextId.current++
    setRipples((prev) => [...prev, { id, x, y, tone }])
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((ripple) => ripple.id !== id))
    }, 650)
  }, [])

  return { ripples, addRipple }
}

function RippleField({ ripples }: { ripples: Ripple[] }) {
  return (
    <>
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className={`pointer-events-none absolute h-36 w-36 rounded-full animate-[ripple_650ms_ease-out_forwards] ${
            ripple.tone === 'success' ? 'bg-white/70' : 'bg-rose-400/70'
          }`}
          style={{ left: ripple.x, top: ripple.y }}
        />
      ))}
    </>
  )
}

/**
 * "Dedo fantasma": andamiaje visual que le muestra al usuario el movimiento
 * a realizar antes de que toque la pantalla. Se oculta en cuanto empieza a
 * tocar y reaparece si falla el intento.
 */
function GhostHint({
  icon: Icon,
  animationClass,
  visible,
}: {
  icon: typeof Hand
  animationClass: string
  visible: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={`flex h-16 items-center justify-center transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <Icon className={`h-12 w-12 text-indigo-400 dark:text-indigo-300/80 ${animationClass}`} strokeWidth={1.5} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Hooks de detección de gestos (compartidos entre metáfora y práctica real)
// ---------------------------------------------------------------------------

function useTapGesture({
  onStart,
  onSuccess,
  onFail,
}: {
  onStart?: () => void
  onSuccess: (x: number, y: number) => void
  onFail: (x: number, y: number) => void
}) {
  const [pressed, setPressed] = useState(false)
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null)

  const handleTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLButtonElement>) => {
      const touch = e.touches[0]
      startRef.current = { x: touch.clientX, y: touch.clientY, t: performance.now() }
      setPressed(true)
      onStart?.()
    },
    [onStart],
  )

  const handleTouchEnd = useCallback(
    (e: ReactTouchEvent<HTMLButtonElement>) => {
      setPressed(false)
      const start = startRef.current
      startRef.current = null
      if (!start) return

      const touch = e.changedTouches[0]
      const rect = e.currentTarget.getBoundingClientRect()
      const elapsed = performance.now() - start.t
      const distance = Math.hypot(touch.clientX - start.x, touch.clientY - start.y)
      const x = touch.clientX - rect.left
      const y = touch.clientY - rect.top

      if (elapsed < 300 && distance < 10) onSuccess(x, y)
      else onFail(x, y)
    },
    [onSuccess, onFail],
  )

  return { pressed, handleTouchStart, handleTouchEnd }
}

type LongPressFailReason = 'moved' | 'released'

function useLongPressGesture({
  duration,
  moveTolerance,
  onStart,
  onTick,
  onSuccess,
  onFail,
}: {
  duration: number
  moveTolerance: number
  onStart?: () => void
  onTick: () => void
  onSuccess: () => void
  onFail: (reason: LongPressFailReason) => void
}) {
  const [progress, setProgress] = useState(0)
  const [pressed, setPressed] = useState(false)

  const rafRef = useRef<number | null>(null)
  const startRef = useRef<{ x: number; y: number; t: number } | null>(null)
  const tickBucketRef = useRef(0)
  const finishedRef = useRef(false)

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  const runLoop = useCallback(() => {
    const start = startRef.current
    if (!start) return
    const elapsed = performance.now() - start.t
    const ratio = Math.min(elapsed / duration, 1)
    setProgress(ratio)

    const bucket = Math.floor(elapsed / 300)
    if (bucket > tickBucketRef.current && ratio < 1) {
      tickBucketRef.current = bucket
      onTick()
    }

    if (ratio >= 1) {
      finishedRef.current = true
      stopLoop()
      startRef.current = null
      setPressed(false)
      onSuccess()
      return
    }

    rafRef.current = requestAnimationFrame(runLoop)
  }, [duration, onSuccess, onTick, stopLoop])

  const fail = useCallback(
    (reason: LongPressFailReason) => {
      if (finishedRef.current) return
      stopLoop()
      startRef.current = null
      setPressed(false)
      setProgress(0)
      onFail(reason)
    },
    [onFail, stopLoop],
  )

  const handleTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLButtonElement>) => {
      if (finishedRef.current) return
      const touch = e.touches[0]
      startRef.current = { x: touch.clientX, y: touch.clientY, t: performance.now() }
      tickBucketRef.current = 0
      setPressed(true)
      stopLoop()
      onStart?.()
      rafRef.current = requestAnimationFrame(runLoop)
    },
    [onStart, runLoop, stopLoop],
  )

  const handleTouchMove = useCallback(
    (e: ReactTouchEvent<HTMLButtonElement>) => {
      const start = startRef.current
      if (!start) return
      const touch = e.touches[0]
      const distance = Math.hypot(touch.clientX - start.x, touch.clientY - start.y)
      if (distance > moveTolerance) fail('moved')
    },
    [fail, moveTolerance],
  )

  const handleTouchEnd = useCallback(() => {
    if (startRef.current && !finishedRef.current) fail('released')
  }, [fail])

  useEffect(() => stopLoop, [stopLoop])

  return { progress, pressed, handleTouchStart, handleTouchMove, handleTouchEnd }
}

function useSwipeGesture({
  trackRef,
  knobSize,
  threshold = 0.7,
  onStart,
  onSuccess,
  onFail,
}: {
  trackRef: RefObject<HTMLDivElement | null>
  knobSize: number
  threshold?: number
  onStart?: () => void
  onSuccess: () => void
  onFail: () => void
}) {
  const startXRef = useRef<number | null>(null)
  const [maxTravel, setMaxTravel] = useState(0)
  const [translateX, setTranslateX] = useState(0)
  const [dragging, setDragging] = useState(false)

  useLayoutEffect(() => {
    function measure() {
      if (trackRef.current) {
        setMaxTravel(Math.max(trackRef.current.clientWidth - knobSize, 0))
      }
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [trackRef, knobSize])

  const handleTouchStart = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      startXRef.current = e.touches[0].clientX - translateX
      setDragging(true)
      onStart?.()
    },
    [onStart, translateX],
  )

  const handleTouchMove = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      if (startXRef.current === null) return
      const raw = e.touches[0].clientX - startXRef.current
      setTranslateX(Math.min(Math.max(raw, 0), maxTravel))
    },
    [maxTravel],
  )

  const handleTouchEnd = useCallback(() => {
    if (startXRef.current === null) return
    startXRef.current = null
    setDragging(false)

    setTranslateX((current) => {
      const reached = maxTravel > 0 && current >= maxTravel * threshold
      if (reached) {
        onSuccess()
        return maxTravel
      }
      onFail()
      return 0
    })
  }, [maxTravel, threshold, onSuccess, onFail])

  return { translateX, dragging, maxTravel, handleTouchStart, handleTouchMove, handleTouchEnd }
}

// ---------------------------------------------------------------------------
// Datos de los módulos
// ---------------------------------------------------------------------------

type ModuleId = 'tap' | 'longpress' | 'swipe'
type Screen = 'welcome' | 'menu' | ModuleId | 'success'

interface ModuleMeta {
  id: ModuleId
  title: string
  englishTerm: string
  description: string
  icon: typeof Bell
}

const MODULES: ModuleMeta[] = [
  { id: 'tap', title: 'Toque simple', englishTerm: 'Tap', description: 'Como el timbre de una casa', icon: Bell },
  {
    id: 'longpress',
    title: 'Presión sostenida',
    englishTerm: 'Long Press',
    description: 'Como un lector de huella',
    icon: Fingerprint,
  },
  { id: 'swipe', title: 'Deslizar', englishTerm: 'Swipe', description: 'Como abrir un cerrojo', icon: Lock },
]

function getNextModule(current: ModuleId, completed: Set<ModuleId>): ModuleId | null {
  const currentIndex = MODULES.findIndex((module) => module.id === current)
  for (let offset = 1; offset <= MODULES.length; offset++) {
    const candidate = MODULES[(currentIndex + offset) % MODULES.length]
    if (candidate.id !== current && !completed.has(candidate.id)) {
      return candidate.id
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------------

/**
 * Cuadro de teoría: nombre del gesto en español + su término en inglés,
 * para que el usuario lo vaya reconociendo (aparece también en apps y tutoriales en inglés).
 */
function TheoryCallout({
  spanishTerm,
  englishTerm,
  explanation,
}: {
  spanishTerm: string
  englishTerm: string
  explanation: string
}) {
  return (
    <div className="w-full max-w-md rounded-2xl border-2 border-indigo-200 bg-indigo-50 px-6 py-4 text-left dark:border-indigo-900 dark:bg-indigo-950/40">
      <p className="text-lg font-bold text-indigo-700 dark:text-indigo-300">
        {spanishTerm}{' '}
        <span className="font-medium text-indigo-500 dark:text-indigo-400">
          · en inglés: “{englishTerm}”
        </span>
      </p>
      <p className="mt-1 text-lg leading-snug text-indigo-900/80 dark:text-indigo-200/80">{explanation}</p>
    </div>
  )
}

function WelcomeScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="h-full w-full overflow-y-auto overscroll-contain bg-gradient-to-b from-indigo-50 to-white dark:from-slate-900 dark:to-slate-950">
      <div className="flex min-h-full w-full flex-col items-center justify-center gap-10 px-8 py-10 text-center">
        <div className="flex h-32 w-32 items-center justify-center rounded-full bg-indigo-600 text-white shadow-[0_20px_50px_-10px_rgba(79,70,229,0.6)]">
          <Sparkles className="h-16 w-16" strokeWidth={1.5} />
        </div>
        <div className="space-y-4">
          <p className="text-5xl font-bold text-slate-900 dark:text-white">HaptiWeb</p>
          <p className="max-w-md text-2xl leading-snug text-slate-600 dark:text-slate-300">
            Aprende a usar la pantalla táctil paso a paso, con ayuda del sonido y la vibración.
          </p>
        </div>
        <button
          type="button"
          onClick={onStart}
          className="rounded-full bg-indigo-600 px-14 py-6 text-3xl font-semibold text-white shadow-lg transition active:scale-95 hover:bg-indigo-500"
        >
          Comenzar
        </button>
      </div>
    </div>
  )
}

function MenuScreen({
  completed,
  onSelect,
}: {
  completed: Set<ModuleId>
  onSelect: (id: ModuleId) => void
}) {
  return (
    <div className="h-full w-full overflow-y-auto overscroll-contain bg-slate-50 dark:bg-slate-950">
      <div className="flex min-h-full w-full flex-col items-center justify-center gap-8 px-8 py-10">
        <p className="text-4xl font-bold text-slate-900 dark:text-white">Elige un ejercicio</p>
        <div className="grid w-full max-w-3xl grid-cols-1 gap-6 sm:grid-cols-3">
          {MODULES.map((module) => {
            const Icon = module.icon
            const done = completed.has(module.id)
            return (
              <button
                key={module.id}
                type="button"
                onClick={() => onSelect(module.id)}
                className="relative flex flex-col items-center gap-3 rounded-3xl border-4 border-slate-200 bg-white p-8 text-center shadow-md transition active:scale-95 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900"
              >
                {done && (
                  <span className="absolute -right-3 -top-3 flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md">
                    <CheckCircle2 className="h-6 w-6" />
                  </span>
                )}
                <Icon className="h-14 w-14 text-indigo-600 dark:text-indigo-400" strokeWidth={1.5} />
                <span className="text-2xl font-semibold text-slate-900 dark:text-white">{module.title}</span>
                <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-sm font-semibold uppercase tracking-wide text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                  {module.englishTerm}
                </span>
                <span className="text-lg text-slate-500 dark:text-slate-400">{module.description}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function ExerciseLayout({
  title,
  onBack,
  message,
  isError,
  children,
}: {
  title: string
  onBack: () => void
  message: string
  isError: boolean
  children: ReactNode
}) {
  return (
    <div className="h-full w-full overflow-y-auto overscroll-contain bg-slate-50 dark:bg-slate-950">
      <div className="flex min-h-full w-full flex-col items-center">
        <div className="flex w-full items-center justify-between px-6 py-5">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 text-xl font-semibold text-slate-600 transition active:scale-95 dark:text-slate-300"
          >
            <ArrowLeft className="h-7 w-7" />
            Menú
          </button>
          <span className="text-2xl font-bold text-slate-900 dark:text-white">{title}</span>
          <span className="w-16" />
        </div>

        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6 px-8 py-6">{children}</div>

        <div
          className={`mb-10 max-w-md rounded-2xl px-6 py-4 text-center text-xl font-medium transition-colors ${
            isError
              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
              : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
          }`}
        >
          {message}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Módulo 1 · Tap (Toque simple)
// ---------------------------------------------------------------------------

function ModuleTapScreen({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [phase, setPhase] = useState<'metafora' | 'realidad'>('metafora')

  if (phase === 'metafora') {
    return <TapMetaphorPhase onBack={onBack} onSuccess={() => setPhase('realidad')} />
  }
  return <TapRealityPhase onBack={onBack} onSuccess={onSuccess} />
}

function TapMetaphorPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [message, setMessage] = useState('Toca el timbre con un golpecito rápido y suelta')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const { ripples, addRipple } = useRipples()
  const triggerFeedback = useFeedback()

  const { pressed, handleTouchStart, handleTouchEnd } = useTapGesture({
    onStart: () => setShowHint(false),
    onSuccess: (x, y) => {
      addRipple(x, y, 'success')
      triggerFeedback('success')
      setMessage('¡Perfecto! Así se toca un botón.')
      setIsError(false)
      window.setTimeout(onSuccess, 500)
    },
    onFail: (x, y) => {
      addRipple(x, y, 'error')
      triggerFeedback('error')
      setMessage('Intenta dar un golpecito rápido, sin arrastrar el dedo')
      setIsError(true)
      setShowHint(true)
    },
  })

  return (
    <ExerciseLayout title="Toque simple" onBack={onBack} message={message} isError={isError}>
      <TheoryCallout
        spanishTerm="Toque simple"
        englishTerm="Tap"
        explanation="El gesto más básico de las pantallas táctiles: presionas y sueltas rápido, sin arrastrar el dedo. Es como tocar el timbre de una casa."
      />
      <GhostHint icon={Pointer} animationClass="animate-[ghost-tap_1.1s_ease-in-out_infinite]" visible={showHint} />
      <button
        type="button"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`relative flex h-48 w-48 touch-none select-none items-center justify-center rounded-full border-8 border-indigo-800/20 bg-gradient-to-b from-indigo-500 to-indigo-700 text-white shadow-[0_12px_0_0_rgba(67,56,202,0.6),0_20px_30px_-5px_rgba(0,0,0,0.4)] transition-transform duration-150 ${
          pressed ? 'scale-95 shadow-[0_4px_0_0_rgba(67,56,202,0.6)]' : ''
        }`}
      >
        <Bell className="h-20 w-20" strokeWidth={1.5} />
        <RippleField ripples={ripples} />
      </button>
    </ExerciseLayout>
  )
}

function TapRealityPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [message, setMessage] = useState('Toca el botón verde "Aceptar" para confirmar')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const { ripples, addRipple } = useRipples()
  const triggerFeedback = useFeedback()

  const { pressed, handleTouchStart, handleTouchEnd } = useTapGesture({
    onStart: () => setShowHint(false),
    onSuccess: (x, y) => {
      addRipple(x, y, 'success')
      triggerFeedback('success')
      setMessage('¡Listo! Así se confirma en una app real.')
      setIsError(false)
      window.setTimeout(onSuccess, 500)
    },
    onFail: (x, y) => {
      addRipple(x, y, 'error')
      triggerFeedback('error')
      setMessage('Dale un toque rápido al botón verde, sin arrastrar el dedo')
      setIsError(true)
      setShowHint(true)
    },
  })

  return (
    <ExerciseLayout title="Toque simple · en la práctica" onBack={onBack} message={message} isError={isError}>
      <p className="max-w-sm text-center text-lg text-slate-500 dark:text-slate-400">
        Ahora practica en una pantalla real, como una notificación de mensajes o del banco.
      </p>
      <GhostHint icon={Pointer} animationClass="animate-[ghost-tap_1.1s_ease-in-out_infinite]" visible={showHint} />
      <div className="w-full max-w-sm rounded-3xl border-2 border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
            <MessageCircle className="h-6 w-6" />
          </div>
          <div className="text-left">
            <p className="text-lg font-bold text-slate-900 dark:text-white">Nuevo mensaje</p>
            <p className="text-base text-slate-500 dark:text-slate-400">Ana quiere hacer una videollamada</p>
          </div>
        </div>
        <button
          type="button"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className={`relative mt-5 flex w-full touch-none select-none items-center justify-center rounded-2xl bg-emerald-500 py-5 text-2xl font-bold text-white shadow-md transition-transform duration-150 ${
            pressed ? 'scale-95' : ''
          }`}
        >
          Aceptar
          <RippleField ripples={ripples} />
        </button>
      </div>
    </ExerciseLayout>
  )
}

// ---------------------------------------------------------------------------
// Módulo 2 · Long Press (Presión sostenida)
// ---------------------------------------------------------------------------

function ModuleLongPressScreen({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [phase, setPhase] = useState<'metafora' | 'realidad'>('metafora')

  if (phase === 'metafora') {
    return <LongPressMetaphorPhase onBack={onBack} onSuccess={() => setPhase('realidad')} />
  }
  return <LongPressRealityPhase onBack={onBack} onSuccess={onSuccess} />
}

function LongPressMetaphorPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [message, setMessage] = useState('Mantén el dedo firme sobre el sensor')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const triggerFeedback = useFeedback()

  const { progress, pressed, handleTouchStart, handleTouchMove, handleTouchEnd } = useLongPressGesture({
    duration: 1500,
    moveTolerance: 14,
    onStart: () => {
      setShowHint(false)
      setIsError(false)
      setMessage('No sueltes...')
    },
    onTick: () => triggerFeedback('progress'),
    onSuccess: () => {
      setMessage('¡Acceso concedido!')
      triggerFeedback('success')
      window.setTimeout(onSuccess, 600)
    },
    onFail: (reason) => {
      setIsError(true)
      setShowHint(true)
      triggerFeedback('error')
      setMessage(
        reason === 'moved'
          ? 'Mantén el dedo quieto, sin moverlo'
          : 'Mantén el dedo sin soltar hasta completar el círculo',
      )
    },
  })

  const ringDegrees = progress * 360
  const ringColor = isError ? '#e11d48' : '#4f46e5'

  return (
    <ExerciseLayout title="Presión sostenida" onBack={onBack} message={message} isError={isError}>
      <TheoryCallout
        spanishTerm="Presión sostenida"
        englishTerm="Long Press"
        explanation="Mantén el dedo apoyado sin soltar, sin moverlo, durante unos segundos. Se usa para acciones especiales, como un lector de huella digital."
      />
      <GhostHint icon={Hand} animationClass="animate-[ghost-press_2.2s_ease-in-out_infinite]" visible={showHint} />
      <div
        className="relative flex h-56 w-56 items-center justify-center rounded-full"
        style={{
          background: `conic-gradient(${ringColor} ${ringDegrees}deg, #e2e8f0 ${ringDegrees}deg 360deg)`,
        }}
      >
        <div className="absolute inset-3 rounded-full bg-white dark:bg-slate-900" />
        <button
          type="button"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`relative z-10 flex h-40 w-40 touch-none select-none items-center justify-center rounded-full bg-slate-100 text-indigo-600 shadow-inner transition-transform duration-150 dark:bg-slate-800 dark:text-indigo-400 ${
            pressed ? 'scale-95' : ''
          }`}
        >
          <Fingerprint className="h-20 w-20" strokeWidth={1.5} />
        </button>
      </div>
    </ExerciseLayout>
  )
}

function LongPressRealityPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [message, setMessage] = useState('Mantén presionado el micrófono para grabar')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const triggerFeedback = useFeedback()

  const { progress, pressed, handleTouchStart, handleTouchMove, handleTouchEnd } = useLongPressGesture({
    duration: 1500,
    moveTolerance: 14,
    onStart: () => {
      setShowHint(false)
      setIsError(false)
      setMessage('Grabando...')
    },
    onTick: () => triggerFeedback('progress'),
    onSuccess: () => {
      setMessage('¡Mensaje de voz grabado!')
      triggerFeedback('success')
      window.setTimeout(onSuccess, 600)
    },
    onFail: (reason) => {
      setIsError(true)
      setShowHint(true)
      triggerFeedback('error')
      setMessage(
        reason === 'moved'
          ? 'Mantén el dedo quieto sobre el micrófono'
          : 'No sueltes el micrófono hasta terminar de grabar',
      )
    },
  })

  const ringDegrees = progress * 360
  const ringColor = isError ? '#e11d48' : '#25d366'

  return (
    <ExerciseLayout title="Presión sostenida · en la práctica" onBack={onBack} message={message} isError={isError}>
      <p className="max-w-sm text-center text-lg text-slate-500 dark:text-slate-400">
        Así se graban notas de voz en apps de mensajería: mantén presionado sin soltar.
      </p>
      <GhostHint icon={Hand} animationClass="animate-[ghost-press_2.2s_ease-in-out_infinite]" visible={showHint} />
      <div className="flex w-full max-w-sm items-center gap-3 rounded-full border-2 border-slate-200 bg-white px-4 py-3 shadow-md dark:border-slate-800 dark:bg-slate-900">
        <span className="flex-1 text-lg text-slate-400 dark:text-slate-500">Mensaje de voz...</span>
        <div
          className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full"
          style={{
            background: `conic-gradient(${ringColor} ${ringDegrees}deg, #e2e8f0 ${ringDegrees}deg 360deg)`,
          }}
        >
          <div className="absolute inset-1 rounded-full bg-white dark:bg-slate-900" />
          <button
            type="button"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className={`relative z-10 flex h-12 w-12 touch-none select-none items-center justify-center rounded-full bg-emerald-500 text-white shadow-md transition-transform duration-150 ${
              pressed ? 'scale-95' : ''
            }`}
          >
            <Mic className="h-6 w-6" />
          </button>
        </div>
      </div>
    </ExerciseLayout>
  )
}

// ---------------------------------------------------------------------------
// Módulo 3 · Swipe (Deslizar)
// ---------------------------------------------------------------------------

function ModuleSwipeScreen({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const [phase, setPhase] = useState<'metafora' | 'realidad'>('metafora')

  if (phase === 'metafora') {
    return <SwipeMetaphorPhase onBack={onBack} onSuccess={() => setPhase('realidad')} />
  }
  return <SwipeRealityPhase onBack={onBack} onSuccess={onSuccess} />
}

function SwipeMetaphorPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const KNOB_SIZE = 88
  const trackRef = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('Desliza el cerrojo hasta el final')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const triggerFeedback = useFeedback()

  const { translateX, dragging, handleTouchStart, handleTouchMove, handleTouchEnd } = useSwipeGesture({
    trackRef,
    knobSize: KNOB_SIZE,
    onStart: () => {
      setShowHint(false)
      setIsError(false)
    },
    onSuccess: () => {
      setMessage('¡Desbloqueado!')
      setIsError(false)
      triggerFeedback('success')
      window.setTimeout(onSuccess, 550)
    },
    onFail: () => {
      setMessage('Sigue deslizando hasta el final del riel')
      setIsError(true)
      setShowHint(true)
      triggerFeedback('error')
    },
  })

  return (
    <ExerciseLayout title="Deslizar" onBack={onBack} message={message} isError={isError}>
      <TheoryCallout
        spanishTerm="Deslizar"
        englishTerm="Swipe"
        explanation="Mueve el dedo de un lado a otro sin levantarlo de la pantalla. Se usa para pasar fotos, cambiar de pantalla o desbloquear, como un cerrojo."
      />
      <GhostHint icon={Pointer} animationClass="animate-[ghost-swipe_1.6s_ease-in-out_infinite]" visible={showHint} />
      <div
        ref={trackRef}
        className="relative h-24 w-full max-w-md overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
      >
        <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-slate-400 dark:text-slate-500">
          Desliza para desbloquear
        </span>
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`absolute left-0 top-0 flex h-24 touch-none select-none items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg ${
            dragging ? '' : 'transition-transform duration-300 ease-out'
          }`}
          style={{ width: KNOB_SIZE, transform: `translateX(${translateX}px)` }}
        >
          <ArrowRight className="h-10 w-10" />
        </div>
      </div>
    </ExerciseLayout>
  )
}

function SwipeRealityPhase({ onSuccess, onBack }: { onSuccess: () => void; onBack: () => void }) {
  const KNOB_SIZE = 76
  const trackRef = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState('Desliza hacia el teléfono verde para contestar')
  const [isError, setIsError] = useState(false)
  const [showHint, setShowHint] = useState(true)
  const triggerFeedback = useFeedback()

  const { translateX, dragging, handleTouchStart, handleTouchMove, handleTouchEnd } = useSwipeGesture({
    trackRef,
    knobSize: KNOB_SIZE,
    onStart: () => {
      setShowHint(false)
      setIsError(false)
    },
    onSuccess: () => {
      setMessage('¡Llamada contestada!')
      setIsError(false)
      triggerFeedback('success')
      window.setTimeout(onSuccess, 550)
    },
    onFail: () => {
      setMessage('Sigue deslizando hasta el ícono verde')
      setIsError(true)
      setShowHint(true)
      triggerFeedback('error')
    },
  })

  return (
    <ExerciseLayout title="Deslizar · en la práctica" onBack={onBack} message={message} isError={isError}>
      <p className="max-w-sm text-center text-lg text-slate-500 dark:text-slate-400">
        Así se contesta una llamada en un celular real.
      </p>
      <GhostHint icon={Pointer} animationClass="animate-[ghost-swipe_1.6s_ease-in-out_infinite]" visible={showHint} />
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 text-center shadow-xl">
        <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-slate-700 text-2xl font-bold text-white">
          M
        </div>
        <p className="mb-6 text-xl font-semibold text-white">Mamá — llamando...</p>
        <div className="flex w-full items-center gap-3">
          <PhoneOff className="h-8 w-8 shrink-0 text-rose-400" />
          <div ref={trackRef} className="relative h-20 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className={`absolute left-0 top-0 flex h-20 touch-none select-none items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg ${
                dragging ? '' : 'transition-transform duration-300 ease-out'
              }`}
              style={{ width: KNOB_SIZE, transform: `translateX(${translateX}px)` }}
            >
              <Phone className="h-8 w-8" />
            </div>
          </div>
          <Phone className="h-8 w-8 shrink-0 text-emerald-400" />
        </div>
      </div>
    </ExerciseLayout>
  )
}

function SuccessScreen({
  moduleTitle,
  onMenu,
  onNext,
  hasNext,
}: {
  moduleTitle: string
  onMenu: () => void
  onNext: () => void
  hasNext: boolean
}) {
  return (
    <div className="h-full w-full overflow-y-auto overscroll-contain bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950 dark:to-slate-950">
      <div className="flex min-h-full w-full flex-col items-center justify-center gap-8 px-8 py-10 text-center">
        <div className="flex h-32 w-32 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl">
          <PartyPopper className="h-16 w-16" strokeWidth={1.5} />
        </div>
        <div className="space-y-3">
          <p className="text-4xl font-bold text-slate-900 dark:text-white">¡Muy bien!</p>
          <p className="text-2xl text-slate-600 dark:text-slate-300">
            Completaste el ejercicio de {moduleTitle}
          </p>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row">
          {hasNext && (
            <button
              type="button"
              onClick={onNext}
              className="rounded-full bg-emerald-600 px-10 py-5 text-2xl font-semibold text-white shadow-lg transition active:scale-95 hover:bg-emerald-500"
            >
              Siguiente ejercicio
            </button>
          )}
          <button
            type="button"
            onClick={onMenu}
            className="rounded-full border-4 border-slate-300 px-10 py-5 text-2xl font-semibold text-slate-700 transition active:scale-95 dark:border-slate-700 dark:text-slate-200"
          >
            Volver al menú
          </button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

function App() {
  const [screen, setScreen] = useState<Screen>('welcome')
  const [activeModule, setActiveModule] = useState<ModuleId | null>(null)
  const [completed, setCompleted] = useState<Set<ModuleId>>(new Set())

  function openModule(id: ModuleId) {
    setActiveModule(id)
    setScreen(id)
  }

  function handleModuleSuccess() {
    if (!activeModule) return
    setCompleted((prev) => new Set(prev).add(activeModule))
    setScreen('success')
  }

  function goToMenu() {
    setActiveModule(null)
    setScreen('menu')
  }

  const nextModuleId = activeModule ? getNextModule(activeModule, completed) : null

  return (
    <div className="h-full w-full select-none font-sans">
      {screen === 'welcome' && <WelcomeScreen onStart={() => setScreen('menu')} />}

      {screen === 'menu' && <MenuScreen completed={completed} onSelect={openModule} />}

      {screen === 'tap' && (
        <ModuleTapScreen onSuccess={handleModuleSuccess} onBack={goToMenu} />
      )}

      {screen === 'longpress' && (
        <ModuleLongPressScreen onSuccess={handleModuleSuccess} onBack={goToMenu} />
      )}

      {screen === 'swipe' && (
        <ModuleSwipeScreen onSuccess={handleModuleSuccess} onBack={goToMenu} />
      )}

      {screen === 'success' && activeModule && (
        <SuccessScreen
          moduleTitle={MODULES.find((module) => module.id === activeModule)?.title ?? ''}
          onMenu={goToMenu}
          onNext={() => nextModuleId && openModule(nextModuleId)}
          hasNext={nextModuleId !== null}
        />
      )}

      <ReloadPrompt />
    </div>
  )
}

export default App
