import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { leerPlantel, type Sesion } from './db'
import { hoyISO } from './fecha'
import { sumarDias } from './plan'
import { cargaPorSemana, historialAsistencia } from './evolucion'

const corta = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
/** Carga semana a semana y asistencia por jugador. */
export default function Seguimiento({ sesiones }: { sesiones: Sesion[] }) {
  const hoy = hoyISO(), plantel = useLiveQuery(leerPlantel, []) ?? [], [dias, setDias] = useState(0)
  const semanas = cargaPorSemana(sesiones, hoy).slice(0, 10), max = Math.max(1, ...semanas.map(x => x.carga))
  const gente = historialAsistencia(sesiones, plantel, hoy, dias ? sumarDias(hoy, -dias) : '')
  return (
    <div className="space-y-4">
      <section className="card p-4"><h2 className="text-xl">Carga por semana</h2>
        <p className="mb-3 text-xs text-suave">Esfuerzo percibido (1 a 10) × minutos de cada sesión. Los minutos son los reales y, si no se midieron, los previstos.</p>
        {semanas.some(x => x.con) ? <ul className="space-y-2">{semanas.map(x => <li key={x.lunes} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-sm"><span className="text-suave">{corta(x.lunes)}</span>
          <span className="min-w-0"><span className="block h-4 rounded bg-acento" style={{ width: `${(x.carga / max) * 100}%` }} />{x.sin > 0 && <span className="text-xs text-aviso">{x.sin} {x.sin === 1 ? 'sesión' : 'sesiones'} sin esfuerzo o sin minutos</span>}</span><b className="marcador text-right text-lg">{x.carga}</b></li>)}</ul>
          : <p className="text-sm text-suave">Todavía no hay datos. Apunta el esfuerzo al terminar el modo pista o en «Después de entrenar».</p>}
      </section>
      <section className="card p-4"><div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-xl">Asistencia</h2>
        <select className="btn" aria-label="Periodo" value={dias} onChange={e => setDias(+e.target.value)}><option value={0}>Todo</option><option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option></select></div>
        <p className="mb-3 text-xs text-suave">Cuentan las sesiones en las que pasaste lista; para cada jugador, desde la primera a la que vino. Los nombres no salen de este dispositivo.</p>
        {!plantel.length ? <p className="text-sm text-suave">Escribe tus jugadores en Ajustes → Jugadores.</p> : !gente.length ? <p className="text-sm text-suave">No has pasado lista en ninguna sesión de este periodo.</p>
          : <ul className="divide-y divide-linea">{gente.map(x => <li key={x.jugador.id} className="flex flex-wrap items-center gap-x-3 py-1.5 text-sm"><span className="min-w-0 flex-1 truncate font-medium">{x.jugador.nombre}{x.jugador.portero && ' (P)'}</span>
            {x.racha > 1 && <span className="rounded bg-balon/20 px-2 py-0.5 text-xs font-semibold text-aviso">{x.racha} ausencias seguidas</span>}<span className="text-suave">{x.vino} de {x.total}</span><b className="marcador w-14 text-right text-lg">{x.pct}%</b></li>)}</ul>}
      </section>
    </div>)
}
