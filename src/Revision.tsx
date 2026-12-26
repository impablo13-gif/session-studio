import { useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, guardarTarea, type Tarea } from './db'
import { useEscape } from './useEscape'
import ImagenAmpliable from './ImagenAmpliable'
import { limpiarTexto, nombreSugerido } from './limpieza'
import { useFocusTrap } from './useFocusTrap'
import { usoPorTarea } from './plan'
import Lote from './Lote'

const pendiente = (t: Tarea) => !t.archivada && !['revisada', 'duplicada', 'manual'].includes(t.estado)
/** Cola de revisión: recorre las tareas importadas que nadie ha validado, primero las usadas o favoritas y, después, de la que más le falta a la que menos. */
export default function Revision({ onClose, onEditar }: { onClose: () => void; onEditar: (id: string) => void }) {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), []), usos = useMemo(() => usoPorTarea(sesiones ?? []), [sesiones]), [lote, setLote] = useState(false)
  const cola = useMemo(() => todas.filter(pendiente).sort((a, b) => +(b.favorita || usos.has(b.id)) - +(a.favorita || usos.has(a.id)) || b.camposFaltantes.length - a.camposFaltantes.length || a.nombre.localeCompare(b.nombre)), [todas, usos])
  const [saltadas, setSaltadas] = useState<string[]>([])
  const ref = useRef<HTMLDivElement>(null)
  useEscape(onClose); useFocusTrap(ref)
  const visibles = cola.filter(t => !saltadas.includes(t.id)), t = visibles[0]
  const [nombre, setNombre] = useState<Record<string, string>>({}), [dur, setDur] = useState<Record<string, string>>({}), [limpio, setLimpio] = useState<Record<string, boolean>>({})
  const texto = t ? (limpio[t.id] ? limpiarTexto(t.descripcion) : t.descripcion) : ''
  const nom = t ? (nombre[t.id] ?? t.nombre) : '', du = t ? (dur[t.id] ?? (t.duracionMin ?? '').toString()) : ''
  const aprobar = () => t && guardarTarea({ ...t, nombre: nom.trim(), descripcion: texto, duracionMin: du === '' ? null : Math.max(0, +du), estado: 'revisada' }, 'revisada en la cola')
  const archivar = () => t && guardarTarea({ ...t, archivada: true }, 'archivada en la cola')
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-pizarra/70 p-3" role="dialog" aria-modal="true" aria-label="Revisar tareas importadas" onKeyDown={e => { if (lote || (e.target as HTMLElement).tagName === 'INPUT') return; if (e.key === 'a') aprobar(); if (e.key === 's') t && setSaltadas([...saltadas, t.id]) }}>
      <div ref={ref} className="card flex max-h-full w-full max-w-3xl flex-col overflow-hidden">
        <header className="flex flex-wrap items-center gap-3 border-b border-linea p-4"><h2 className="mr-auto text-2xl">Revisar tareas importadas</h2><span className="text-sm text-suave">{visibles.length} por revisar{saltadas.length > 0 && ` · ${saltadas.length} saltadas`}</span>{cola.length > 0 && <button className="btn" aria-pressed={lote} onClick={() => setLote(!lote)}>{lote ? 'Una a una' : 'Varias a la vez'}</button>}<button className="btn" onClick={onClose}>Cerrar</button></header>
        {lote ? <Lote cola={cola} /> : !t ? <div className="p-10 text-center"><p className="display text-2xl">No queda nada por revisar</p><p className="mt-1 text-sm text-suave">{saltadas.length ? 'Solo quedan las que has saltado.' : 'Todas las tareas importadas están validadas.'}</p>{saltadas.length > 0 && <button className="btn mt-3" onClick={() => setSaltadas([])}>Volver a las saltadas</button>}</div> : (
          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 sm:grid-cols-[1fr_16rem]">
            <div className="min-w-0 space-y-2">
              <label className="block text-xs text-suave">Nombre<input className="input mt-0.5 text-lg font-semibold" value={nom} placeholder="Sin nombre" onChange={e => setNombre({ ...nombre, [t.id]: e.target.value })} /></label>
              <div className="flex flex-wrap items-center gap-2">{!nom.trim() && <button className="btn" onClick={() => setNombre({ ...nombre, [t.id]: nombreSugerido(t.descripcion) })} title="Primera línea del texto">Proponer nombre</button>}<label className="text-xs text-suave">Duración (min) <input type="number" min="0" className="input !inline-block !w-20 px-2 py-1" value={du} onChange={e => setDur({ ...dur, [t.id]: e.target.value })} /></label><button className="btn" onClick={() => setLimpio({ ...limpio, [t.id]: !limpio[t.id] })}>{limpio[t.id] ? 'Ver texto original' : 'Limpiar texto'}</button></div>
              <div className="flex flex-wrap gap-1.5">{t.seccion && <span className="chip">{t.seccion.toLowerCase()}</span>}{t.duracionMin != null && <span className="chip">{t.duracionMin}'</span>}{t.espacio && <span className="chip">{t.espacio}</span>}</div>
              {t.camposFaltantes.length > 0 && <p className="rounded-lg bg-balon/15 p-2 text-sm text-aviso">No encontrado en el original: {t.camposFaltantes.join(', ')}</p>}
              <p className="whitespace-pre-wrap text-sm leading-relaxed">{texto || <i className="text-suave">Sin descripción</i>}</p>
              {t.objetivos && <p className="text-sm"><b>Objetivos:</b> {t.objetivos}</p>}
              {t.procedencia && <p className="text-xs text-suave">{t.procedencia.ruta} · pág. {t.procedencia.pagina}</p>}
            </div>
            <div className="rounded-xl bg-papel p-2">{t.grafico ? <ImagenAmpliable src={t.grafico} alt="Esquema" className="w-full rounded" /> : <p className="p-6 text-center text-xs text-suave">sin esquema</p>}</div>
          </div>)}
        {t && !lote && <footer className="flex flex-wrap gap-2 border-t border-linea p-3">
          <button className="btn btn-p" onClick={aprobar}>Aprobar <kbd className="text-xs opacity-70">A</kbd></button>
          <button className="btn" onClick={() => onEditar(t.id)}>Corregir</button>
          <button className="btn" onClick={() => setSaltadas([...saltadas, t.id])}>Saltar <kbd className="text-xs opacity-60">S</kbd></button>
          <button className="btn ml-auto text-peligro" onClick={archivar}>Archivar</button></footer>}
      </div>
    </div>)
}
