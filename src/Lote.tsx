import { useMemo, useState } from 'react'
import { cambiarLote, type Tarea } from './db'
import { SECCIONES } from './seccion'
import { temasDe, TEMAS_BASE } from './plan'
import { norm } from './search'
import { avisar } from './toast'

/** Revisión de varias tareas a la vez. Todo queda en el historial y se puede deshacer. */
export default function Lote({ cola }: { cola: Tarea[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set()), [q, setQ] = useState(''), [max, setMax] = useState(100)
  const lista = useMemo(() => { const n = norm(q.trim()); return n ? cola.filter(t => norm(`${t.nombre} ${t.descripcion} ${t.seccion}`).includes(n)) : cola }, [cola, q])
  const vistas = lista.slice(0, max), elegidas = cola.filter(t => sel.has(t.id)), todas = vistas.length > 0 && vistas.every(t => sel.has(t.id))
  const aplicar = async (fn: (t: Tarea) => Partial<Tarea>, motivo: string, hecho: string) => {
    const n = elegidas.length, deshacer = await cambiarLote(elegidas.map(t => t.id), fn, motivo)
    avisar(`${n} ${n === 1 ? 'tarea' : 'tareas'}: ${hecho}`, deshacer, 15000)
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-linea p-3">
        <input type="search" className="input min-w-0 flex-1 basis-40" placeholder="Filtrar la lista…" aria-label="Filtrar la lista" value={q} onChange={e => setQ(e.target.value)} />
        <button className="btn" onClick={() => setSel(todas ? new Set() : new Set([...sel, ...vistas.map(t => t.id)]))}>{todas ? 'Quitar selección' : `Elegir las ${vistas.length} visibles`}</button>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">{vistas.map(t => <li key={t.id}><label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-papel">
        <input type="checkbox" checked={sel.has(t.id)} onChange={() => { const n = new Set(sel); if (!n.delete(t.id)) n.add(t.id); setSel(n) }} />
        {t.grafico ? <img src={t.grafico} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded bg-papel object-contain" /> : <span className="h-12 w-16 shrink-0 rounded bg-papel" />}
        <span className="min-w-0 flex-1"><span className="line-clamp-1 text-sm font-medium">{t.nombre || '(sin nombre)'}</span><span className="line-clamp-1 text-xs text-suave">{[t.seccion.toLowerCase() || 'sin parte', temasDe(t).join(', '), t.descripcion].filter(Boolean).join(' · ')}</span></span></label></li>)}
        {lista.length > max && <li className="p-2 text-center"><button className="btn" onClick={() => setMax(max + 200)}>Ver más ({lista.length - max})</button></li>}
        {!lista.length && <li className="p-6 text-center text-sm text-suave">Ninguna tarea coincide.</li>}</ul>
      <footer className="flex flex-wrap items-center gap-2 border-t border-linea p-3">
        <span className="text-sm" role="status">{elegidas.length} elegidas</span>
        <button className="btn btn-p" disabled={!elegidas.length} onClick={() => aplicar(() => ({ estado: 'revisada' }), 'revisada en lote', 'marcadas como revisadas')}>Marcar revisadas</button>
        <select className="btn max-w-40" disabled={!elegidas.length} value="" aria-label="Poner contenido a las elegidas" onChange={e => { const v = e.target.value; if (v) aplicar(t => ({ temas: [...new Set([...temasDe(t), v])] }), 'contenido en lote', `contenido «${v}»`) }}><option value="">+ Contenido…</option>{TEMAS_BASE.map(x => <option key={x}>{x}</option>)}</select>
        <select className="btn max-w-40" disabled={!elegidas.length} value="" aria-label="Poner parte de la sesión a las elegidas" onChange={e => { const v = e.target.value; if (v) aplicar(() => ({ seccion: v }), 'parte en lote', v.toLowerCase()) }}><option value="">Parte…</option>{SECCIONES.filter(Boolean).map(x => <option key={x}>{x}</option>)}</select>
        <button className="btn ml-auto text-peligro" disabled={!elegidas.length} onClick={() => aplicar(() => ({ archivada: true }), 'archivada en lote', 'archivadas')}>Archivar</button>
      </footer>
    </>)
}
