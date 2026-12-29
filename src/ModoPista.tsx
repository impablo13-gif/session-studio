import { useEffect, useMemo, useRef, useState } from 'react'
import { db, tareaEnSesion, type Sesion, type Tarea } from './db'
import { bandaSeccion } from './seccion'
import { avisoAsistencia, detalles, enlaceVideo, horario, VALORACIONES } from './plan'
import { faseSerie, textoSeries } from './series'
import { useLiveQuery } from 'dexie-react-hooks'
import ConMovimiento from './campograma/Reproductor'
import Dictar, { anexar } from './Dictar'
import Rpe from './Rpe'
import { acreditar, borrarReales, desfase, guardarPunto, pasos, puntoGuardado, quedan, type Crono, type Paso } from './pista'
import Alternativas from './Alternativas'
import Asistencia from './Asistencia'
import { useEscape } from './useEscape'
import ImagenAmpliable from './ImagenAmpliable'
import PistaVacia from './PistaVacia'

const mmss = (s: number) => `${s < 0 ? '+' : ''}${String(Math.floor(Math.abs(s) / 60)).padStart(2, '0')}:${String(Math.abs(s) % 60).padStart(2, '0')}`
function pitido(hz = 880) { try { const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = hz; g.gain.value = 0.15; o.start(); o.stop(c.currentTime + 0.5) } catch { /* sin audio */ } }
const inicio = (p?: Paso): Crono => ({ uid: p?.uid ?? '', rest: p?.plan ?? 0, fin: null, desde: null })
const OSCURO = '!bg-white/10 !text-white'

/** Guion para la pista: un paso cada vez (tarea o pausa), letra grande, cronómetro y hora prevista. Recuerda por dónde iba. */
export default function ModoPista({ s, onClose, onCambiar, onDibujar }: { onDibujar: (uid: string, d: any, png: string) => void; s: Sesion; onClose: () => void; onCambiar: (fn: (d: Sesion) => void, undo?: boolean) => void }) {
  const lista = useMemo(() => pasos(s), [s]), hor = useMemo(() => horario(s), [s])
  const [previo, setPrevio] = useState(() => { const g = puntoGuardado(s.id); return g && pasos(s).some(p => p.uid === g.uid) ? g : null })
  const [c, setC] = useState<Crono>(() => previo ?? inicio(lista[0])), [, tic] = useState(0)
  const avisado = useRef(quedan(c) <= 0)
  const i = Math.max(0, lista.findIndex(p => p.uid === c.uid)), cur = lista[i], corre = c.fin != null, rest = quedan(c)
  const [simple, setSimple] = useState(() => localStorage.getItem('ss.pistaSimple') !== '0'), [fin, setFin] = useState(false)
  const verSimple = (v: boolean) => { setSimple(v); localStorage.setItem('ss.pistaSimple', v ? '1' : '0') }
  const ser = cur?.t?.series, fase = ser ? faseSerie(ser, cur.plan - rest) : null, tramo = fase ? `${cur.uid} ${fase.serie} ${fase.descansa}` : '', antes = useRef(tramo)
  // El vídeo pudo añadirse a la biblioteca después de montar la sesión.
  const deBiblioteca = useLiveQuery(async () => (cur?.t?.tareaId ? (await db.tareas.get(cur.t.tareaId))?.video : undefined), [cur?.t?.tareaId])
  const poner = (n: Crono) => { setC(n); guardarPunto(s.id, n) }
  /** Apunta en la sesión lo que lleva corriendo este paso. */
  const apuntar = () => { if (c.desde != null) { const seg = Math.round((Date.now() - c.desde) / 1000); if (seg > 0) onCambiar(d => acreditar(d, c.uid, seg), false) } }
  // Sin minutos previstos el paso cuenta hacia arriba y no avisa.
  const ir = (j: number) => { if (!lista[j] || j === i) return; apuntar(); avisado.current = !lista[j].min; poner(inicio(lista[j])) }
  const alternar = () => { if (corre) { apuntar(); poner({ ...c, rest, fin: null, desde: null }) } else { const a = Date.now(); poner({ ...c, fin: a + c.rest * 1000, desde: a }) } }
  const sumar = () => { avisado.current = false; poner({ ...c, rest: c.rest + 60, fin: c.fin == null ? null : c.fin + 60000 }) }
  const enTareaDe = (uid: string, fn: (x: NonNullable<Paso['t']>) => void, undo = true) => onCambiar(d => { const x = d.bloques.flatMap(b => b.tareas).find(y => y.uid === uid); if (x) fn(x) }, undo)
  // Una serie más alarga a la vez lo previsto y lo que queda: la serie en curso no se mueve.
  const otraSerie = () => { const mas = (ser!.trabajo + ser!.descanso) * 60; avisado.current = false; enTareaDe(cur.uid, x => { x.series = { ...x.series!, n: x.series!.n + 1 } }); poner({ ...c, rest: c.rest + mas, fin: c.fin == null ? null : c.fin + mas * 1000 }) }
  const reiniciar = () => { apuntar(); avisado.current = !cur.min; poner(inicio(cur)) }
  // Al salir el reloj sigue: lo que ya ha corrido queda apuntado y al volver se cuenta desde aquí.
  const salir = () => { if (!previo && corre) { apuntar(); guardarPunto(s.id, { ...c, desde: Date.now() }) } onClose() }
  const terminar = () => { apuntar(); setC({ ...c, rest, fin: null, desde: null }); guardarPunto(s.id, null); setFin(true) }
  const deNuevo = () => { onCambiar(borrarReales); guardarPunto(s.id, null); avisado.current = !lista[0].min; setC(inicio(lista[0])); setPrevio(null) }
  useEscape(fin ? onClose : salir)
  // Cuenta contra el reloj: con la pantalla bloqueada o la app en segundo plano el navegador frena los intervalos.
  useEffect(() => { if (!corre) return; const h = setInterval(() => tic(x => x + 1), 250); return () => clearInterval(h) }, [corre])
  useEffect(() => { if (!previo && corre && rest <= 0 && !avisado.current) { avisado.current = true; pitido(); navigator.vibrate?.([300, 150, 300]) } }, [rest, corre, previo])
  // Cambio de serie o de descanso: tono agudo para trabajar, grave para parar.
  useEffect(() => { const a = antes.current; antes.current = tramo; if (corre && !previo && tramo && a && a !== tramo && a.split(' ')[0] === tramo.split(' ')[0]) { pitido(fase!.descansa ? 440 : 880); navigator.vibrate?.(fase!.descansa ? 500 : [200, 100, 200]) } }, [tramo, corre, previo])
  useEffect(() => { let w: any; (navigator as any).wakeLock?.request('screen').then((x: any) => (w = x)).catch(() => {}); return () => { w?.release?.() } }, [])
  const teclas = useRef((_: KeyboardEvent) => {})
  teclas.current = e => { if (previo || fin || document.querySelector('.campo[role=dialog]') || (e.target as HTMLElement).closest?.('input,textarea,select')) return; if (e.key === 'ArrowRight') ir(i + 1); else if (e.key === 'ArrowLeft') ir(i - 1); else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button,summary')) { e.preventDefault(); alternar() } }
  useEffect(() => { const k = (e: KeyboardEvent) => teclas.current(e); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [])
  if (!cur) return <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white"><div className="text-center"><p className="display text-3xl">La sesión no tiene tareas</p><button className="btn mt-4" onClick={onClose}>Volver</button></div></div>
  const titulo = (p: Paso) => (p.t ? p.t.snapshot.nombre || '(sin nombre)' : 'Pausa')
  if (previo) return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra p-6 text-white" role="dialog" aria-modal="true" aria-label="Continuar la sesión">
      <div className="max-w-md space-y-4 text-center"><p className="text-white/70">Te quedaste en el paso {i + 1} de {lista.length}</p><p className="display text-4xl">{titulo(cur)}</p>
        <p className="marcador text-5xl">{mmss(rest)}</p><p className="text-sm text-white/70">{corre ? 'El cronómetro ha seguido corriendo.' : 'El cronómetro está en pausa.'}</p>
        <button className="btn btn-p w-full" autoFocus onClick={() => setPrevio(null)}>Continuar</button>
        <button className={'btn w-full ' + OSCURO} onClick={deNuevo}>Empezar de nuevo (borra los tiempos reales)</button><button className="btn w-full !border-0 !bg-transparent !text-white/70" onClick={onClose}>Volver</button></div></div>)
  if (fin) return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-pizarra p-6 text-white" role="dialog" aria-modal="true" aria-label="Sesión terminada">
      <div className="w-full max-w-md space-y-4 text-center"><p className="display text-4xl">Sesión terminada</p><p className="text-lg">¿Cómo de dura ha sido?</p>
        <Rpe valor={s.rpe} onCambiar={v => onCambiar(d => { d.rpe = v })} clase={OSCURO} /><p className="text-sm text-white/70">1 es muy suave y 10, el máximo. Puedes dejarlo sin poner.</p>
        <textarea className="input !border-white/20 !bg-white/10 !text-white placeholder:text-white/50" rows={3} placeholder="Balance de la sesión" aria-label="Balance de la sesión" value={s.balance ?? ''} onChange={e => onCambiar(d => { d.balance = e.target.value }, false)} />
        <div className="flex flex-wrap justify-center gap-2"><Dictar className={OSCURO} onTexto={x => onCambiar(d => { d.balance = anexar(d.balance, x) })} /><button className="btn btn-p" onClick={onClose}>Cerrar</button></div></div></div>)
  const t = cur.t, tr = t && hor?.tareas[t.uid], sig = lista[i + 1]
  const aviso = t && avisoAsistencia(t.snapshot, s.jugadores, s.porteros), det = t && detalles(t.snapshot)
  const hay = (n: number) => onCambiar(d => { d.jugadores = Math.max(0, n) })
  const enTarea = (fn: (x: NonNullable<Paso['t']>) => void, undo = true) => enTareaDe(t!.uid, fn, undo)
  const video = t && enlaceVideo(t.snapshot.video || deBiblioteca)
  // Sustituir cambia la tarea del paso, pero no lo que ya se ha entrenado ni el cronómetro.
  const sustituir = (n: Tarea) => enTarea(x => { const { uid, duracionMin, segReales } = x; Object.assign(x, tareaEnSesion(n), { uid, duracionMin: duracionMin ?? n.duracionMin, segReales, adaptacion: '', nota: undefined, valoracion: undefined }) })
  const faltan = lista.slice(i + 1).reduce((a, x) => a + x.min, 0)
  const dif = corre || lista.some(p => p.seg) ? desfase(s, cur.uid, rest) : null
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-pizarra text-white" role="dialog" aria-modal="true" aria-label="Modo pista">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm text-white/70"><b className={'rounded-lg px-3 py-1 text-base uppercase tracking-wide ' + bandaSeccion(cur.bloque)}>{cur.bloque}</b><span>{i + 1} de {lista.length}</span>{tr && <span className="text-balon">{tr.ini}–{tr.fin}</span>}
        {dif != null && <span role="status" className={'font-semibold ' + (dif > 0 ? 'text-balon' : 'text-white')}>{dif === 0 ? 'En hora' : dif > 0 ? `${dif} min de retraso` : `${-dif} min de adelanto`}</span>}<span className="ml-auto flex gap-2"><button className={'btn ' + OSCURO} aria-pressed={!simple} onClick={() => verSimple(!simple)}>{simple ? 'Ver todo' : 'Vista simple'}</button><button className={'btn ' + OSCURO} onClick={salir}>Salir</button></span></header>
      {simple ? <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto p-4 text-center"><h2 className="display text-3xl sm:text-5xl">{titulo(cur)}</h2>
        {t?.snapshot.grafico ? <div key={t.uid} className="w-full"><ConMovimiento campograma={t.snapshot.campograma}><ImagenAmpliable src={t.snapshot.grafico} alt="Esquema de la tarea" className="mx-auto max-h-[50vh] w-auto rounded-xl" /></ConMovimiento></div>
          : <>{t && <PistaVacia key={t.uid} inicial={t.snapshot.campograma} onGuardar={(d, p) => onDibujar(t.uid, d, p)} className="mx-auto max-h-[35vh] w-auto rounded-xl" />}<p className="max-w-[60ch] whitespace-pre-wrap text-left text-xl leading-relaxed sm:text-2xl">{t ? t.snapshot.descripcion : 'Cambios y agua.'}</p></>}</div> :
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <h2 className="display text-4xl sm:text-6xl">{titulo(cur)}</h2>
          {!t ? <p className="text-xl text-white/80">Cambios y agua. {sig && <>Después: <b>{titulo(sig)}</b></>}</p> : <>
            <p className="text-white/70">{[t.snapshot.espacio, t.snapshot.jugadores].filter(Boolean).join(' · ')}</p>
            {video && <a className={'btn w-fit ' + OSCURO} href={video} target="_blank" rel="noopener noreferrer">▶ Ver vídeo</a>}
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
            <textarea key={t.uid} className="input !border-white/20 !bg-white/10 !text-white placeholder:text-white/50" rows={2} placeholder="Nota rápida: qué funcionó, qué cambiarías" aria-label="Nota rápida" value={t.nota ?? ''} onChange={e => enTarea(x => { x.nota = e.target.value }, false)} />
            <Dictar key={'v' + t.uid} className={OSCURO} onTexto={v => enTarea(x => { x.nota = anexar(x.nota, v) })} /></div>}
        </div>
        {t && !t.snapshot.grafico && <div key={t.uid} className="order-first lg:order-none lg:w-[38%]"><PistaVacia inicial={t.snapshot.campograma} onGuardar={(d, p) => onDibujar(t.uid, d, p)} className="mx-auto max-h-[35vh] w-auto rounded-xl lg:max-h-full lg:w-full" /></div>}
        {t?.snapshot.grafico && <div key={t.uid} className="order-first lg:order-none lg:w-[38%]"><ConMovimiento campograma={t.snapshot.campograma}><ImagenAmpliable src={t.snapshot.grafico} alt="Esquema de la tarea" className="mx-auto max-h-[35vh] w-auto rounded-xl lg:max-h-full lg:w-full" /></ConMovimiento></div>}
      </div>}
      <p className="truncate border-t border-white/10 px-3 py-1.5 text-sm text-white/70">{sig ? <>Después: <b className="text-white">{titulo(sig)}</b>{sig.min > 0 && ` · ${sig.min}'`} · quedan {faltan}' de sesión</> : 'Último paso de la sesión'}</p>
      {ser && <p role="status" className={'px-3 py-1.5 text-center text-xl font-bold ' + (fase?.descansa ? 'bg-balon text-pizarra' : 'bg-white/10')}>{fase ? <>{fase.descansa ? 'Descanso' : `Serie ${fase.serie} de ${ser.n}`}<span className="ml-3 text-sm font-normal" aria-hidden>{fase.descansa ? `después, serie ${fase.serie + 1} de ${ser.n}` : textoSeries(ser)} · quedan {mmss(rest)} de tarea</span></> : 'Series terminadas'}</p>}
      <footer className="flex flex-wrap items-center gap-3 border-t border-white/10 p-3">
        {!simple && <button className={'btn ' + OSCURO} onClick={() => ir(i - 1)} disabled={i === 0}>← Anterior</button>}
        <div className={'marcador text-5xl sm:text-6xl ' + (!cur.min ? '' : rest <= 0 && corre ? 'text-peligro' : (fase ? fase.quedan <= 10 : rest <= 60) && corre ? 'text-balon' : '')} aria-live="off">{mmss(fase ? fase.quedan : rest)}</div>
        <button className="btn btn-p" onClick={alternar}>{corre ? 'Pausar' : 'Iniciar'}</button>
        {!simple && <><button className={'btn ' + OSCURO} onClick={reiniciar}>Reiniciar</button>
        {ser ? <button className={'btn ' + OSCURO} onClick={otraSerie}>+1 serie</button> : <button className={'btn ' + OSCURO} onClick={sumar}>+1 min</button>}</>}
        {sig ? <button className="btn btn-p ml-auto" onClick={() => ir(i + 1)}>Siguiente →</button> : <button className="btn btn-p ml-auto" onClick={terminar}>Terminar</button>}
      </footer>
    </div>)
}
