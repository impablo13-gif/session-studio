import type { CSSProperties } from 'react'
import type { Sesion } from './db'
import { horario } from './plan'

/** Toda la sesión en un A4: esquemas grandes en rejilla y lo justo de texto. En pantalla estrecha se lee en una columna. */
export default function HojaPista({ s }: { s: Sesion }) {
  const h = horario(s)
  const tareas = s.bloques.flatMap(b => b.tareas.map(t => ({ t, bloque: b.nombre })))
  const filas = Math.max(1, Math.ceil(tareas.length / 2))
  return (
    <article className="hoja-pista mx-auto my-4 bg-white p-3 shadow print:m-0 print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 border-b-2 border-acento pb-1">
        <h1 className="text-2xl">{s.nombre || 'Sesión'}</h1>
        <span className="text-xs">{[s.fecha.split('-').reverse().join('/'), s.horaInicio, s.lugar, s.jugadores != null && `${s.jugadores} jug.`, s.porteros != null && `${s.porteros} port.`].filter(Boolean).join(' · ')}</span>
      </header>
      {!tareas.length && <p className="py-6 text-center text-sm text-suave">La sesión no tiene tareas.</p>}
      <ol className="rejilla-pista mt-2 gap-2" style={{ '--filas': filas } as CSSProperties}>
        {tareas.map(({ t, bloque }, i) => (
          <li key={t.uid} className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-linea p-1.5">
            <div className="flex justify-between gap-2 text-[11px] text-suave"><span className="truncate">{bloque}</span><b className="shrink-0 text-tinta">{h?.tareas[t.uid]?.ini} {t.duracionMin != null && `${t.duracionMin}'`}</b></div>
            <div className="line-clamp-2 text-sm font-bold leading-tight">{i + 1}. {t.snapshot.nombre || '(sin nombre)'}</div>
            {t.snapshot.grafico && <img src={t.snapshot.grafico} alt={`Esquema de ${t.snapshot.nombre}`} className="min-h-0 w-full flex-1 object-contain" />}
            <p className={'text-[11px] leading-snug ' + (t.snapshot.grafico ? 'line-clamp-3' : 'line-clamp-[9]')}>{t.adaptacion.trim() || t.snapshot.descripcion}</p>
          </li>))}
      </ol>
    </article>)
}
