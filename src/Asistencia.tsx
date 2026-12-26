import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { leerPlantel, type Sesion } from './db'
import { pasarLista, repartir } from './plantel'

/** Pasar lista y hacer equipos. Los nombres se quedan en este dispositivo. */
export default function Asistencia({ s, onCambiar }: { s: Sesion; onCambiar: (fn: (d: Sesion) => void) => void }) {
  const plantel = useLiveQuery(leerPlantel, []) ?? [], [n, setN] = useState(s.equipos?.length || 2)
  if (!plantel.length) return <p className="text-sm text-suave">Para pasar lista y hacer equipos, escribe tus jugadores en Ajustes → Jugadores.</p>
  const ids = s.asistencia ?? [], estan = plantel.filter(j => ids.includes(j.id)), marcar = (x: string[]) => onCambiar(d => pasarLista(d, x, plantel))
  const nombre = (id: string) => { const j = plantel.find(x => x.id === id); return j ? j.nombre + (j.portero ? ' (P)' : '') : '' }
  const sueltos = s.equipos ? estan.filter(j => !s.equipos!.some(e => e.includes(j.id))).map(j => j.id) : []
  const mover = (id: string, a: number) => onCambiar(d => { d.equipos = d.equipos!.map((e, i) => { const x = e.filter(y => y !== id); return i === a ? [...x, id] : x }) })
  const fila = (id: string, en: number) => <li key={id} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate">{nombre(id)}</span>
    <select className="btn !px-1" value={en} aria-label={`Equipo de ${nombre(id)}`} onChange={e => mover(id, +e.target.value)}>{en < 0 && <option value={-1}>—</option>}{s.equipos!.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></li>
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm"><b role="status">{estan.length} de {plantel.length}</b><button className="btn" onClick={() => marcar(plantel.map(j => j.id))}>Están todos</button>{ids.length > 0 && <button className="btn" onClick={() => marcar([])}>Ninguno</button>}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quién ha venido">{plantel.map(j => { const on = ids.includes(j.id); return <button key={j.id} aria-pressed={on} className={'chip !min-h-9 !text-sm ' + (on ? 'chip-on' : '')} onClick={() => marcar(on ? ids.filter(x => x !== j.id) : [...ids, j.id])}>{nombre(j.id)}</button> })}</div>
      {estan.length > 1 && <div className="flex flex-wrap items-center gap-2 text-sm"><label>Equipos <select className="btn" value={n} onChange={e => setN(+e.target.value)}>{[2, 3, 4].map(x => <option key={x}>{x}</option>)}</select></label>
        <button className="btn btn-p" onClick={() => onCambiar(d => { d.equipos = repartir(estan, n) })}>{s.equipos ? 'Repartir otra vez' : 'Repartir'}</button>{s.equipos && <button className="btn" onClick={() => onCambiar(d => { delete d.equipos })}>Quitar equipos</button>}</div>}
      {s.equipos && <div className="grid gap-2 sm:grid-cols-2">{s.equipos.map((e, i) => <section key={i} className="rounded-xl border border-linea p-2"><h4 className="mb-1 text-sm font-semibold">Equipo {i + 1} · {e.length}</h4><ul className="space-y-1">{e.map(id => fila(id, i))}</ul></section>)}
        {sueltos.length > 0 && <section className="rounded-xl border border-balon p-2"><h4 className="mb-1 text-sm font-semibold">Sin equipo · {sueltos.length}</h4><ul className="space-y-1">{sueltos.map(id => fila(id, -1))}</ul></section>}</div>}
    </div>)
}
