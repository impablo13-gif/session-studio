import { useEffect, useMemo, useRef, useState } from 'react'
import type { Sesion } from './db'
import { horario } from './plan'
import { useEscape } from './useEscape'
import ImagenAmpliable from './ImagenAmpliable'

const mmss = (s: number) => `${s < 0 ? '+' : ''}${String(Math.floor(Math.abs(s) / 60)).padStart(2, '0')}:${String(Math.abs(s) % 60).padStart(2, '0')}`
function pitido() { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.15; o.start(); o.stop(c.currentTime + 0.5) } catch { /* sin audio */ } }

/** Guion para la pista: una tarea cada vez, letra grande, cronómetro y hora prevista. */
export default function ModoPista({ s, onClose }: { s: Sesion; onClose: () => void }) {
  const lista = useMemo(() => s.bloques.flatMap(b => b.tareas.map(t => ({ t, bloque: b.nombre }))), [s])
  const hor = useMemo(() => horario(s), [s])
  const [i, setI] = useState(0), [rest, setRest] = useState<number>(() => (lista[0]?.t.duracionMin ?? 0) * 60), [corre, setCorre] = useState(false)
  const avisado = useRef(false)
  useEscape(onClose)
  useEffect(() => { setRest((lista[i]?.t.duracionMin ?? 0) * 60); setCorre(false); avisado.current = false }, [i, lista])
  useEffect(() => { if (!corre) return; const h = setInterval(() => setRest(r => r - 1), 1000); return () => clearInterval(h) }, [corre])
  useEffect(() => { if (corre && rest <= 0 && !avisado.current) { avisado.current = true; pitido() } }, [rest, corre])
  useEffect(() => { let w: any; (navigator as any).wakeLock?.request('screen').then((x: any) => (w = x)).catch(() => {}); return () => { w?.release?.() } }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI(x => Math.min(lista.length - 1, x + 1)); else if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1)); else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setCorre(c => !c) } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [lista.length])
  const cur = lista[i]
  if (!cur) return <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white"><div className="text-center"><p className="display text-3xl">La sesión no tiene tareas</p><button className="btn mt-4" onClick={onClose}>Volver</button></div></div>
  const { t, bloque } = cur, tr = hor?.tareas[t.uid]
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-pizarra text-white" role="dialog" aria-modal="true" aria-label="Modo pista">
      <header className="flex items-center gap-3 p-3 text-sm text-white/70"><span>{bloque}</span><span>Tarea {i + 1} de {lista.length}</span>{tr && <span className="text-balon">{tr.ini}–{tr.fin}</span>}<button className="btn ml-auto !bg-white/10 !text-white" onClick={onClose}>Salir</button></header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="display text-4xl sm:text-6xl">{t.snapshot.nombre || '(sin nombre)'}</h2>
          <p className="text-white/70">{[t.snapshot.espacio, t.snapshot.jugadores].filter(Boolean).join(' · ')}</p>
          <p className="max-w-[60ch] whitespace-pre-wrap text-xl leading-relaxed sm:text-2xl">{t.snapshot.descripcion}</p>
          {t.snapshot.objetivos && <p className="text-lg text-white/80"><b>Objetivos:</b> {t.snapshot.objetivos}</p>}
          {t.adaptacion.trim() && <p className="rounded-lg bg-white/10 p-3 text-lg"><b>Adaptación:</b> {t.adaptacion}</p>}
        </div>
        {t.snapshot.grafico && <div className="lg:w-[38%]"><ImagenAmpliable src={t.snapshot.grafico} alt="Esquema de la tarea" className="w-full rounded-xl" /></div>}
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t border-white/10 p-3">
        <button className="btn !bg-white/10 !text-white" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>← Anterior</button>
        <div className={'marcador text-5xl sm:text-6xl ' + (rest <= 0 && corre ? 'text-peligro' : rest <= 60 && corre ? 'text-balon' : '')} aria-live="off">{mmss(rest)}</div>
        <button className="btn btn-p" onClick={() => setCorre(!corre)}>{corre ? 'Pausar' : 'Iniciar'}</button>
        <button className="btn !bg-white/10 !text-white" onClick={() => { setRest((t.duracionMin ?? 0) * 60); setCorre(false); avisado.current = false }}>Reiniciar</button>
        <button className="btn btn-p ml-auto" onClick={() => setI(Math.min(lista.length - 1, i + 1))} disabled={i === lista.length - 1}>Siguiente →</button>
      </footer>
    </div>)
}
