import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Sesion, type Tarea } from './db'
import { alternativasPara, usoPorTarea } from './plan'

/** Botón «Ver alternativas» para una tarea que no sale con la gente de hoy. */
export default function Alternativas({ s, tarea, onElegir }: { s: Sesion; tarea: Tarea; onElegir: (t: Tarea) => void }) {
  const [abierto, setAbierto] = useState(false)
  const todas = useLiveQuery(() => db.tareas.toArray(), [])
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), [])
  const lista = useMemo(() => abierto && todas ? alternativasPara(todas, tarea, s.jugadores ?? 99, s.porteros, new Set(s.bloques.flatMap(b => b.tareas.map(t => t.tareaId ?? ''))), usoPorTarea(sesiones ?? [])) : [], [abierto, todas, sesiones, tarea, s])
  if (!abierto) return <button className="btn" onClick={() => setAbierto(true)}>Ver alternativas</button>
  return (
    <div className="w-full space-y-1.5 rounded-xl border border-linea bg-hoja p-2 text-tinta">
      <div className="flex items-center justify-between gap-2 text-xs text-suave"><span>{lista.length ? 'Parecidas que sí salen hoy' : todas ? 'No encuentro ninguna parecida que diga que sale con esta gente.' : 'Buscando…'}</span><button className="btn" onClick={() => setAbierto(false)}>Cerrar</button></div>
      {lista.map(t => <div key={t.id} className="flex items-center gap-2">
        {t.grafico ? <img src={t.grafico} alt="" loading="lazy" className="h-12 w-16 rounded bg-papel object-contain" /> : <span className="h-12 w-16 rounded bg-papel" />}
        <span className="min-w-0 flex-1 text-sm"><span className="line-clamp-2 font-medium">{t.nombre}</span><span className="text-xs text-suave">{t.duracionMin != null && `${t.duracionMin}' `}{t.espacio}</span></span>
        <button className="btn btn-p" onClick={() => { setAbierto(false); onElegir(t) }}>Usar esta</button></div>)}
    </div>)
}
