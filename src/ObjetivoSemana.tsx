import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { cambioPlantel } from './autocopia'
import { db, leerObjetivos, type Sesion, type Tarea } from './db'
import { minutosPorTema, TEMAS_BASE } from './plan'

/** Minutos que quiero dedicar a cada contenido en la semana y cuánto falta. `ss` son las sesiones de esa semana. */
export default function ObjetivoSemana({ lun, ss, biblioteca }: { lun: string; ss: Sesion[]; biblioteca: Tarea[] }) {
  const objs = useLiveQuery(leerObjetivos, []), [ed, setEd] = useState<Record<string, string> | null>(null)
  if (!objs) return null
  const metas = Object.entries(objs[lun]?.temas ?? {}), hecho = new Map(minutosPorTema(ss, biblioteca).temas)
  // Al fijarlo por primera vez se parte del último que se puso.
  const editar = () => { const previa = Object.keys(objs).filter(k => k < lun && Object.keys(objs[k].temas).length).sort().at(-1); setEd(Object.fromEntries((metas.length ? metas : Object.entries(previa ? objs[previa].temas : {})).map(([k, v]) => [k, String(v)]))) }
  const guardar = async () => {
    const temas = Object.fromEntries(Object.entries(ed!).map(([k, v]) => [k, Math.round(+v)] as const).filter(([, v]) => v > 0))
    await db.ajustes.put({ clave: 'objetivos', valor: { ...(await leerObjetivos()), [lun]: { temas, ts: Date.now() } } }); await cambioPlantel(); setEd(null)
  }
  if (ed) return (
    <form className="mt-2 space-y-2 rounded-xl border border-linea bg-papel p-3 text-sm" onSubmit={e => { e.preventDefault(); guardar() }}>
      <b>Minutos por contenido esta semana</b>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[...new Set([...TEMAS_BASE, ...Object.keys(ed), ...biblioteca.flatMap(t => t.temas ?? [])])].map(x => <label key={x} className="flex flex-col justify-end text-xs text-suave">{x}<input type="number" inputMode="numeric" min={0} className="input mt-0.5" value={ed[x] ?? ''} onChange={e => setEd({ ...ed, [x]: e.target.value })} /></label>)}</div>
      <div className="flex gap-2"><button className="btn btn-p">Guardar objetivo</button><button type="button" className="btn" onClick={() => setEd(null)}>Cancelar</button></div>
    </form>)
  if (!metas.length) return <button className="btn mt-2" onClick={editar}>Fijar objetivo de la semana</button>
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" aria-label="Objetivo de la semana"><b>Objetivo de la semana</b>
      {metas.map(([x, m]) => { const h = hecho.get(x) ?? 0; return <span key={x}>{x} <b>{h}/{m}'</b> <span className={h >= m ? 'text-ok' : 'text-aviso'}>{h >= m ? 'cumplido' : `faltan ${m - h}`}</span></span> })}
      <button className="text-acento underline" onClick={editar}>Cambiar</button></div>)
}
