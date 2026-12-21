import { useEffect, useMemo, useRef, useState } from 'react'
import { tareaEnSesion, type Sesion, type Tarea } from './db'
import { bandaSeccion } from './seccion'
import { avisoAsistencia, horario, VALORACIONES } from './plan'
import Alternativas from './Alternativas'
import { useEscape } from './useEscape'
import ImagenAmpliable from './ImagenAmpliable'

const mmss = (s: number) => `${s < 0 ? '+' : ''}${String(Math.floor(Math.abs(s) / 60)).padStart(2, '0')}:${String(Math.abs(s) % 60).padStart(2, '0')}`
function pitido() { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(c.currentTime + 0.5) } catch { /* sin audio */ } }

/** Guion para la pista: una tarea cada vez, letra grande, cronómetro y hora prevista. */
export default function ModoPista({ s, onClose, onCambiar }: { s: Sesion; onClose: () => void; onCambiar: (fn: (d: Sesion) => void) => void }) {
  const lista = useMemo(() => s.bloques.flatMap(b => b.tareas.map(t => ({ t, bloque: b.nombre }))), [s])
  const hor = useMemo(() => horario(s), [s])
  const [i, setI] = useState(0), [rest, setRest] = useState<number>(() => (lista[0]?.t.duracionMin ?? 0) * 60), [corre, setCorre] = useState(false)
  const avisado = useRef(false)
  useEscape(onClose)
  useEffect(() => { setRest((lista[i]?.t.duracionMin ?? 0) * 60); setCorre(false); avisado.current = false }, [i, lista[i]?.t.uid])
  // Cuenta contra el reloj: con la pantalla bloqueada o la app en segundo plano el navegador frena los intervalos.
  const fin = useRef(0)
  useEffect(() => { if (!corre) return; fin.current = Date.now() + rest * 1000; const h = setInterval(() => setRest(Math.ceil((fin.current - Date.now()) / 1000)), 250); return () => clearInterval(h) }, [corre])
  const sumar = (seg: number) => { fin.current += seg * 1000; setRest(r => r + seg); avisado.current = false }
  useEffect(() => { if (corre && rest <= 0 && !avisado.current) { avisado.current = true; pitido(); navigator.vibrate?.([300, 150, 300]) } }, [rest, corre])
  useEffect(() => { let w: any; (navigator as any).wakeLock?.request('screen').then((x: any) => (w = x)).catch(() => {}); return () => { w?.release?.() } }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI(x => Math.min(lista.length - 1, x + 1)); else if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)); else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setCorre(c => !c) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [lista.length])
  const cur = lista[i]
  if (!cur) return <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white"><div className="text-center"><p className="display text-3xl">La sesión no tiene tareas</p><button className="btn mt-4" onClick={onClose}>Volver</button></div></div>
  const { t, bloque } = cur, tr = hor?.tareas[t.uid], sig = lista[i + 1]
  const aviso = avisoAsistencia(t.snapshot, s.jugadores, s.porteros)
  const hay = (n: number) => onCambiar(d => { d.jugadores = Math.max(0, n) })
  const sustituir = (n: Tarea) => onCambiar(d => { for (const b of d.bloques) { const j = b.tareas.findIndex(x => x.uid === t.uid); if (j >= 0) b.tareas[j] = { ...tareaEnSesion(n), duracionMin: t.duracionMin ?? n.duracionMin } } })
  const quedan = lista.slice(i + 1).reduce((a, x) => a + (x.t.duracionMin ?? 0), 0)
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-pizarra text-white" role="dialog" aria-modal="true" aria-label="Modo pista">
      <header className="flex items-center gap-3 p-3 text-sm text-white/70"><b className={'rounded-lg px-3 py-1 text-base uppercase tracking-wide ' + bandaSeccion(bloque)}>{bloque}</b><span>Tarea {i + 1} de {lista.length}</span>{tr && <span className="text-balon">{tr.ini}–{tr.fin}</span>}<button className="btn ml-auto !bg-white/10 !text-white" onClick={onClose}>Salir</button></header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="display text-4xl sm:text-6xl">{t.snapshot.nombre || '(sin nombre)'}</h2>
          <p className="text-white/70">{[t.snapshot.espacio, t.snapshot.jugadores].filter(Boolean).join(' · ')}</p>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Jugadores que han venido">
            <span className="text-sm text-white/70">Hoy somos</span>
            <button className="btn !bg-white/10 !text-white" onClick={() => hay((s.jugadores ?? 12) - 1)} aria-label="Un jugador menos">−</button>
            <b className="marcador min-w-8 text-center text-2xl">{s.jugadores ?? '—'}</b>
            <button className="btn !bg-white/10 !text-white" onClick={() => hay((s.jugadores ?? 11) + 1)} aria-label="Un jugador más">+</button>
            {aviso && <><span className="rounded-lg bg-balon px-2 py-1 text-sm font-semibold text-pizarra" role="status">Esta tarea {aviso}</span><Alternativas key={t.uid} s={s} tarea={t.snapshot} onElegir={sustituir} /></>}
          </div>
          <p className="max-w-[60ch] whitespace-pre-wrap text-xl leading-relaxed sm:text-2xl">{t.snapshot.descripcion}</p>
          {t.snapshot.objetivos && <p className="text-lg text-white/80"><b>Objetivos:</b> {t.snapshot.objetivos}</p>}
          {t.adaptacion.trim() && <p className="rounded-lg bg-white/10 p-3 text-lg"><b>Adaptación:</b> {t.adaptacion}</p>}
          <div className="flex flex-wrap items-center gap-2 pt-2" role="group" aria-label="Cómo ha funcionado">
            <span className="text-sm text-white/70">¿Cómo ha ido?</span>
            {VALORACIONES.map(([v, l]) => <button key={v} className={'btn ' + (t.valoracion === v ? 'btn-p' : '!bg-white/10 !text-white')} aria-pressed={t.valoracion === v} onClick={() => onCambiar(d => { const x = d.bloques.flatMap(b => b.tareas).find(y => y.uid === t.uid)!; x.valoracion = x.valoracion === v ? undefined : v })}>{l}</button>)}
          </div>
        </div>
        {t.snapshot.grafico && <div className="order-first lg:order-none lg:w-[38%]"><ImagenAmpliable src={t.snapshot.grafico} alt="Esquema de la tarea" className="mx-auto max-h-[35vh] w-auto rounded-xl lg:max-h-full lg:w-full" /></div>}
      </div>
      <p className="truncate border-t border-white/10 px-3 py-1.5 text-sm text-white/70">{sig ? <>Después: <b className="text-white">{sig.t.snapshot.nombre || '(sin nombre)'}</b>{sig.t.duracionMin != null && ` · ${sig.t.duracionMin}'`} · quedan {quedan}' de sesión</> : 'Última tarea de la sesión'}</p>
      <footer className="flex flex-wrap items-center gap-3 border-t border-white/10 p-3">
        <button className="btn !bg-white/10 !text-white" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>← Anterior</button>
        <div className={'marcador text-5xl sm:text-6xl ' + (rest <= 0 && corre ? 'text-peligro' : rest <= 60 && corre ? 'text-balon' : '')} aria-live="off">{mmss(rest)}</div>
        <button className="btn btn-p" onClick={() => setCorre(!corre)}>{corre ? 'Pausar' : 'Iniciar'}</button>
        <button className="btn !bg-white/10 !text-white" onClick={() => { setRest((t.duracionMin ?? 0) * 60); setCorre(false); avisado.current = false }}>Reiniciar</button>
        <button className="btn !bg-white/10 !text-white" onClick={() => sumar(60)}>+1 min</button>
        <button className="btn btn-p ml-auto" onClick={() => setI(Math.min(lista.length - 1, i + 1))} disabled={i === lista.length - 1}>Siguiente →</button>
      </footer>
    </div>)
}
