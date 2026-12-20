import { useMemo, useState } from 'react'
import { buscar, sinFiltros } from './search'
import type { Tarea } from './db'

/** Campo para añadir tareas a un bloque escribiendo: Enter añade la primera, ↑↓ eligen. */
export default function AnadirRapido({ tareas, onAdd, id }: { tareas: Tarea[]; onAdd: (t: Tarea) => void; id: string }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0)
  const res = useMemo(() => (q.trim().length >= 2 ? buscar(tareas, { ...sinFiltros, q }).slice(0, 6) : []), [tareas, q])
  const elegir = (t: Tarea) => { onAdd(t); setQ(''); setI(0) }
  return (
    <div className="relative">
      <input className="input" placeholder="Añadir tarea escribiendo su nombre o contenido…" aria-label="Añadir tarea escribiendo" role="combobox" aria-expanded={res.length > 0} aria-controls={id} aria-autocomplete="list" value={q}
        onChange={e => { setQ(e.target.value); setI(0) }}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(res.length - 1, i + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)) } else if (e.key === 'Enter' && res[i]) { e.preventDefault(); elegir(res[i]) } else if (e.key === 'Escape' && q) { e.stopPropagation(); setQ('') } }} />
      {res.length > 0 && <ul id={id} role="listbox" className="card absolute z-20 mt-1 max-h-72 w-full overflow-y-auto p-1">{res.map((t, k) => (
        <li key={t.id} role="option" aria-selected={k === i}><button className={'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ' + (k === i ? 'bg-acento/10' : 'hover:bg-papel')} onMouseEnter={() => setI(k)} onClick={() => elegir(t)}>
          {t.grafico ? <img src={t.grafico} alt="" className="h-8 w-12 rounded bg-papel object-contain" /> : <span className="h-8 w-12 rounded bg-papel" />}
          <span className="min-w-0 flex-1 truncate font-medium">{t.nombre || '(sin nombre)'}</span><span className="shrink-0 text-xs text-suave">{t.seccion.toLowerCase()} {t.duracionMin != null && `· ${t.duracionMin}'`}</span></button></li>))}</ul>}
    </div>)
}
