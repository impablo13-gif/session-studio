// Lo que pasa después de entrenar, visto en el tiempo: carga por semana y asistencia por jugador.
import type { Jugador, Sesion } from './db'
import { lunes, minReales } from './plan'

/** Minutos para la carga: los reales de cada tarea o, si no se midieron, los previstos. Sin tareas (un partido), la duración prevista. */
export const minutosCarga = (s: Sesion) => s.bloques.reduce((a, b) => a + b.tareas.reduce((x, t) => x + (minReales(t.segReales) ?? t.duracionMin ?? 0), 0), 0) || (s.duracionPrevista ?? 0)
/** Esfuerzo percibido (1 a 10) × minutos. null si no se apuntó el esfuerzo o no hay minutos. */
export const carga = (s: Sesion) => (s.rpe && minutosCarga(s) ? s.rpe * minutosCarga(s) : null)

export interface SemanaCarga { lunes: string; carga: number; con: number; sin: number }
/** Carga de cada semana con sesiones hasta hoy, de la más reciente a la más antigua. `sin` = sesiones sin carga. */
export function cargaPorSemana(ss: Sesion[], hoy: string): SemanaCarga[] {
  const m = new Map<string, SemanaCarga>()
  for (const s of ss) { if (s.plantilla || s.fecha > hoy) continue
    const l = lunes(s.fecha), x = m.get(l) ?? { lunes: l, carga: 0, con: 0, sin: 0 }, c = carga(s)
    if (c == null) x.sin++; else { x.carga += c; x.con++ }
    m.set(l, x) }
  return [...m.values()].sort((a, b) => b.lunes.localeCompare(a.lunes))
}

export interface Asistente { jugador: Jugador; vino: number; total: number; pct: number; racha: number } // racha = ausencias seguidas hasta hoy
/** Solo cuentan las sesiones en las que se pasó lista. A cada jugador se le cuenta desde la primera a la que vino. */
export function historialAsistencia(ss: Sesion[], plantel: Jugador[], hoy: string, desde = ''): Asistente[] {
  const con = ss.filter(s => !s.plantilla && s.fecha <= hoy && s.asistencia?.length).sort((a, b) => a.fecha.localeCompare(b.fecha))
  return plantel.map(jugador => {
    const primera = con.findIndex(s => s.asistencia!.includes(jugador.id))
    const suyas = con.slice(Math.max(0, primera)).filter(s => s.fecha >= desde), v = suyas.map(s => s.asistencia!.includes(jugador.id))
    const vino = v.filter(Boolean).length
    return { jugador, vino, total: v.length, pct: v.length ? Math.round((vino / v.length) * 100) : 0, racha: v.length - 1 - v.lastIndexOf(true) }
  }).filter(x => x.total).sort((a, b) => b.racha - a.racha || a.pct - b.pct || a.jugador.nombre.localeCompare(b.jugador.nombre))
}
