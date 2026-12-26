import { useEffect, useMemo, useRef, useState } from 'react'
import { tareaEnSesion, type Sesion, type Tarea } from './db'
import { bandaSeccion } from './seccion'
import { avisoAsistencia, detalles, horario, VALORACIONES } from './plan'
import { acreditar, borrarReales, desfase, guardarPunto, pasos, puntoGuardado, quedan, type Crono, type Paso } from './pista'
import Alternativas from './Alternativas'
import Asistencia from './Asistencia'
import { useEscape } from './useEscape'
import ImagenAmpliable from './ImagenAmpliable'

const mmss = (s: number) => `${s < 0 ? '+' : ''}${String(Math.floor(Math.abs(s) / 60)).padStart(2, '0')}:${String(Math.abs(s) % 60).padStart(2, '0')}`
function pitido() { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(c.currentTime + 0.5) } catch { /* sin audio */ } }
const inicio = (p?: Paso): Crono => ({ uid: p?.uid ?? '', rest: (p?.min ?? 0) * 60, fin: null, desde: null })
const OSCURO = '!bg-white/10 !text-white'

/** Guion para la pista: un paso cada vez (tarea o pausa), letra grande, cronómetro y hora prevista. Recuerda por dónde iba. */
export default function ModoPista({ s, onClose, onCambiar }: { s: Sesion; onClose: () => void; onCambiar: (fn: (d: Sesion) => void, undo?: boolean) => void }) {
  const lista = useMemo(() => pasos(s), [s]), hor = useMemo(() => horario(s), [s])
  const [previo, setPrevio] = useState(() => { const g = puntoGuardado(s.id); return g && pasos(s).some(p => p.uid === g.uid) ? g : null })
  const [c, setC] = useState<Crono>(() => previo ?? inicio(lista[0])), [, tic] = useState(0)
  const avisado = useRef(quedan(c) <= 0)
  const i = Math.max(0, lista.findIndex(p => p.uid === c.uid)), cur = lista[i], corre = c.fin != null, rest = quedan(c)
  const poner = (n: Crono) => { setC(n); guardarPunto(s.id, n) }
  /** Apunta en la sesión lo que lleva corriendo este paso. */
  const apuntar = () => { if (c.desde != null) { const seg = Math.round((Date.now() - c.desde) / 1000); if (seg > 0) onCambiar(d => acreditar(d, c.uid, seg), false) } }
  // Sin minutos previstos el paso cuenta hacia arriba y no avisa.
  const ir = (j: number) => { if (!lista[j] || j === i) return; apuntar(); avisado.current = !lista[j].min; poner(inicio(lista[j])) }
  const alternar = () => { if (corre) { apuntar(); poner({ ...c, rest, fin: null, desde: null }) } else { const a = Date.now(); poner({ ...c, fin: a + c.rest * 1000, desde: a }) } }
  const sumar = () => { avisado.current = false; poner({ ...c, rest: c.rest + 60, fin: c.fin == null ? null : c.fin + 60000 }) }
  const reiniciar = () => { apuntar(); avisado.current = !cur.min; poner(inicio(cur)) }
  // Al salir el reloj sigue: lo que ya ha corrido queda apuntado y al volver se cuenta desde aquí.
  const salir = () => { if (!previo && corre) { apuntar(); guardarPunto(s.id, { ...c, desde: Date.now() }) } onClose() }
  const terminar = () => { apuntar(); guardarPunto(s.id, null); onClose() }
  const deNuevo = () => { onCambiar(borrarReales); guardarPunto(s.id, null); avisado.current = !lista[0].min; setC(inicio(lista[0])); setPrevio(null) }
  useEscape(salir)
  // Cuenta contra el reloj: con la pantalla bloqueada o la app en segundo plano el navegador frena los intervalos.
  useEffect(() => { if (!corre) return; const h = setInterval(() => tic(x => x + 1), 250); return () => clearInterval(h) }, [corre])
  useEffect(() => { if (!previo && corre && rest <= 0 && !avisado.current) { avisado.current = true; pitido(); navigator.vibrate?.([300, 150, 300]) } }, [rest, corre, previo])
  useEffect(() => { let w: any; (navigator as any).wakeLock?.request('screen').then((x: any) => (w = x)).catch(() => {}); return () => { w?.release?.() } }, [])
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = e => { if (previo || (e.target as HTMLElement).closest?.('input,textarea,select')) return; if (e.key === 'ArrowRight') ir(i + 1); else if (e.key === 'ArrowLeft') ir(i - 1); else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button,summary')) { e.preventDefault(); alternar() } }
  useEffect(() => { const k = (e: KeyboardEvent) => teclas.current(e); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  if (!cur) return <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white"><div className="text-center"><p className="display text-3xl">La sesión no tiene tareas</p><button className="btn mt-4" onClick={onClose}>Volver</button></div></div>
  const titulo = (p: Paso) => (p.t ? p.t.snapshot.nombre || '(sin nombre)' : 'Pausa')
  if (previo) return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white" role="dialog" aria-modal="true" aria-label="Continuar la sesión">
      <div className="max-w-md space-y-4 text-center"><p className="text-white/70">Te quedaste en el paso {i + 1} de {lista.length}</p><p className="display text-4xl">{titulo(cur)}</p>
        <p className="marcador text-5xl">{mmss(rest)}</p><p className="text-sm text-white/70">{corre ? 'El cronómetro ha seguido corriendo.' : 'El cronómetro está en pausa.'}</p>
        <button className="btn btn-p w-full" autoFocus onClick={() => setPrevio(null)}>Continuar</button>
        <button className={'btn w-full ' + OSCURO} onClick={deNuevo}>Empezar de nuevo (borra los tiempos reales)</button><button className="btn w-full !border-0 !bg-transparent !text-white/70" onClick={onClose}>Volver</button></div></div>)
  const t = cur.t, tr = t && hor?.tareas[t.uid], sig = lista[i + 1]
  const aviso = t && avisoAsistencia(t.snapshot, s.jugadores, s.porteros), det = t && detalles(t.snapshot)
  const hay = (n: number) => onCambiar(d => { d.jugadores = Math.max(0, n) })
  const enTarea = (fn: (x: NonNullable<Paso['t']>) => void, undo = true) => onCambiar(d => { const x = d.bloques.flatMap(b => b.tareas).find(y => y.uid === t!.uid); if (x) fn(x) }, undo)
  // Sustituir cambia la tarea del paso, pero no lo que ya se ha entrenado ni el cronómetro.
  const sustituir = (n: Tarea) => enTarea(x => { const { uid, duracionMin, segReales } = x; Object.assign(x, tareaEnSesion(n), { uid, duracionMin: duracionMin ?? n.duracionMin, segReales, adaptacion: '', nota: undefined, valoracion: undefined }) })
  const faltan = lista.slice(i + 1).reduce((a, x) => a + x.min, 0)
  const dif = corre || lista.some(p => p.seg) ? desfase(s, cur.uid, rest) : null
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-pizarra text-white" role="dialog" aria-modal="true" aria-label="Modo pista">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm text-white/70"><b className={'rounded-lg px-3 py-1 text-base uppercase tracking-wide ' + bandaSeccion(cur.bloque)}>{cur.bloque}</b><span>{i + 1} de {lista.length}</span>{tr && <span className="text-balon">{tr.ini}–{tr.fin}</span>}
        {dif != null && <span role="status" className={'font-semibold ' + (dif > 0 ? 'text-balon' : 'text-white')}>{dif === 0 ? 'En hora' : dif > 0 ? `${dif} min de retraso` : `${-dif} min de adelanto`}</span>}<button className={'btn ml-auto ' + OSCURO} onClick={salir}>Salir</button></header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="display text-4xl sm:text-6xl">{titulo(cur)}</h2>
          {!t ? <p className="text-xl text-white/80">Cambios y agua. {sig && <>Después: <b>{titulo(sig)}</b></>}</p> : <>
            <p className="text-white/70">{[t.snapshot.espacio, t.snapshot.jugadores].filter(Boolean).join(' · ')}</p>
            {det!.consignas && <div className="rounded-xl border-l-8 border-l-balon bg-white/10 p-3"><b className="text-balon">Consignas</b><p className="whitespace-pre-wrap text-xl leading-snug sm:text-2xl">{det!.consignas}</p></div>}
            <p className="max-w-[60ch] whitespace-pre-wrap text-xl leading-relaxed sm:text-2xl">{t.snapshot.descripcion}</p>
            {det!.reglas && <p className="whitespace-pre-wrap text-lg"><b>Reglas:</b> {det!.reglas}</p>}
            {t.adaptacion.trim() && <p className="rounded-lg bg-white/10 p-3 text-lg"><b>Adaptación:</b> {t.adaptacion}</p>}
            {t.snapshot.objetivos && <p className="text-lg text-white/80"><b>Objetivos:</b> {t.snapshot.objetivos}</p>}
            {det!.otros.length > 0 && <details className="rounded-lg bg-white/10 p-3"><summary className="cursor-pointer">{det!.otros.map(x => x[0]).join(', ')}</summary>{det!.otros.map(([k, v]) => <p key={k} className="mt-2 whitespace-pre-wrap text-lg"><b>{k}:</b> {v}</p>)}</details>}
          </>}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Jugadores que han venido">
            <span className="text-sm text-white/70">Hoy somos</span>
            <button className={'btn ' + OSCURO} onClick={() => hay((s.jugadores ?? 12) - 1)} aria-label="Un jugador menos">−</button>
            <b className="marcador min-w-8 text-center text-2xl">{s.jugadores ?? '—'}</b>
            <button className={'btn ' + OSCURO} onClick={() => hay((s.jugadores ?? 11) + 1)} aria-label="Un jugador más">+</button>
            {t && aviso && <><span className="rounded-lg bg-balon px-2 py-1 text-sm font-semibold text-pizarra" role="status">Esta tarea {aviso}</span><Alternativas key={t.uid} s={s} tarea={t.snapshot} onElegir={sustituir} /></>}
          </div>
          <details className="rounded-lg bg-white/10 p-3"><summary className="cursor-pointer">Lista y equipos</summary><div className="mt-2 rounded-xl bg-hoja p-3 text-tinta"><Asistencia s={s} onCambiar={onCambiar} /></div></details>
          {t && <div className="space-y-2 pt-2"><div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cómo ha funcionado">
            <span className="text-sm text-white/70">¿Cómo ha ido?</span>
            {VALORACIONES.map(([v, l]) => <button key={v} className={'btn ' + (t.valoracion === v ? 'btn-p' : OSCURO)} aria-pressed={t.valoracion === v} onClick={() => enTarea(x => { x.valoracion = x.valoracion === v ? undefined : v })}>{l}</button>)}</div>
            <textarea key={t.uid} className="input !border-white/20 !bg-white/10 !text-white placeholder:text-white/50" rows={2} placeholder="Nota rápida: qué funcionó, qué cambiarías" aria-label="Nota rápida" value={t.nota ?? ''} onChange={e => enTarea(x => { x.nota = e.target.value }, false)} /></div>}
        </div>
        {t?.snapshot.grafico && <div className="order-first lg:order-none lg:w-[38%]"><ImagenAmpliable src={t.snapshot.grafico} alt="Esquema de la tarea" className="mx-auto max-h-[35vh] w-auto rounded-xl lg:max-h-full lg:w-full" /></div>}
      </div>
      <p className="truncate border-t border-white/10 px-3 py-1.5 text-sm text-white/70">{sig ? <>Después: <b className="text-white">{titulo(sig)}</b>{sig.min > 0 && ` · ${sig.min}'`} · quedan {faltan}' de sesión</> : 'Último paso de la sesión'}</p>
      <footer className="flex flex-wrap items-center gap-3 border-t border-white/10 p-3">
        <button className={'btn ' + OSCURO} onClick={() => ir(i - 1)} disabled={i === 0}>← Anterior</button>
        <div className={'marcador text-5xl sm:text-6xl ' + (!cur.min ? '' : rest <= 0 && corre ? 'text-peligro' : rest <= 60 && corre ? 'text-balon' : '')} aria-live="off">{mmss(rest)}</div>
        <button className="btn btn-p" onClick={alternar}>{corre ? 'Pausar' : 'Iniciar'}</button>
        <button className={'btn ' + OSCURO} onClick={reiniciar}>Reiniciar</button>
        <button className={'btn ' + OSCURO} onClick={sumar}>+1 min</button>
        {sig ? <button className="btn btn-p ml-auto" onClick={() => ir(i + 1)}>Siguiente →</button> : <button className="btn btn-p ml-auto" onClick={terminar}>Terminar</button>}
      </footer>
    </div>)
}
