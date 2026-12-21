// Junta los datos de otro dispositivo sin machacar: por cada tarea o sesión gana la versión modificada más tarde.
import { db, leerBorradas, type Historial, type Sesion, type Tarea } from './db'

/** Las tareas importadas sin tocar llevan la fecha de instalación en cada dispositivo: no cuentan como cambio. */
export const selloTarea = (t: Tarea) => (t.origen === 'importada' && t.modificada - t.creada < 1000 ? 0 : t.modificada)
export interface Datos { tareas: Tarea[]; sesiones: Sesion[]; historial: Historial[]; borradas: Record<string, number> }

export function planJuntar(local: Datos, otro: Datos) {
  const borradas = { ...local.borradas }
  for (const [id, ts] of Object.entries(otro.borradas)) borradas[id] = Math.max(ts, borradas[id] ?? 0)
  const lt = new Map(local.tareas.map(t => [t.id, t])), ls = new Map(local.sesiones.map(s => [s.id, s]))
  const viva = (id: string, ts: number) => !borradas[id] || ts > borradas[id]
  const tareas = otro.tareas.filter(t => { const m = lt.get(t.id); return viva(t.id, selloTarea(t)) && (!m || selloTarea(t) > selloTarea(m)) })
  const sesiones = otro.sesiones.filter(s => { const m = ls.get(s.id); return viva(s.id, s.modificada) && (!m || s.modificada > m.modificada) })
  const llegan = new Set([...tareas, ...sesiones].map(x => x.id))
  const sobra = (id: string, ts: number) => !llegan.has(id) && !viva(id, ts)
  const quitarTareas = local.tareas.filter(t => sobra(t.id, selloTarea(t)))
  const quitarSesiones = local.sesiones.filter(s => sobra(s.id, s.modificada))
  const visto = new Set(local.historial.map(h => h.tareaId + ':' + h.ts))
  const historial = otro.historial.filter(h => !visto.has(h.tareaId + ':' + h.ts))
  return { tareas, sesiones, quitarTareas, quitarSesiones, historial, borradas }
}
export type Plan = ReturnType<typeof planJuntar>

export async function datosLocales(): Promise<Datos> {
  return { tareas: await db.tareas.toArray(), sesiones: await db.sesiones.toArray(), historial: await db.historial.toArray(), borradas: await leerBorradas() }
}

interface Deshacer { tareas: Tarea[]; sesiones: Sesion[]; tareasNuevas: string[]; sesionesNuevas: string[]; historial: number[]; borradas: Record<string, number> }

export async function aplicarJuntar(p: Plan) {
  await db.transaction('rw', db.tareas, db.sesiones, db.historial, db.ajustes, async () => {
    const tPrev = (await db.tareas.bulkGet(p.tareas.map(t => t.id))).filter((t): t is Tarea => !!t)
    const sPrev = (await db.sesiones.bulkGet(p.sesiones.map(s => s.id))).filter((s): s is Sesion => !!s)
    const hay = new Set([...tPrev, ...sPrev].map(x => x.id))
    const d: Deshacer = { tareas: [...tPrev, ...p.quitarTareas], sesiones: [...sPrev, ...p.quitarSesiones], tareasNuevas: p.tareas.filter(t => !hay.has(t.id)).map(t => t.id), sesionesNuevas: p.sesiones.filter(s => !hay.has(s.id)).map(s => s.id), historial: [], borradas: await leerBorradas() }
    // La versión sustituida de cada tarea queda también en su historial.
    const antes = tPrev.map(t => ({ tareaId: t.id, ts: Date.now(), motivo: 'antes de juntar dispositivos', snapshot: t }))
    for (const h of [...p.historial.map(({ id: _omit, ...h }) => h), ...antes]) d.historial.push((await db.historial.add(h)) as number)
    await db.tareas.bulkDelete(p.quitarTareas.map(t => t.id)); await db.sesiones.bulkDelete(p.quitarSesiones.map(s => s.id))
    await db.tareas.bulkPut(p.tareas); await db.sesiones.bulkPut(p.sesiones)
    await db.ajustes.put({ clave: 'borradas', valor: p.borradas }); await db.ajustes.put({ clave: 'antesDeJuntar', valor: d })
  })
}

export async function deshacerJuntar(): Promise<boolean> {
  const d = (await db.ajustes.get('antesDeJuntar'))?.valor as Deshacer | undefined
  if (!d) return false
  await db.transaction('rw', db.tareas, db.sesiones, db.historial, db.ajustes, async () => {
    await db.tareas.bulkDelete(d.tareasNuevas); await db.sesiones.bulkDelete(d.sesionesNuevas)
    await db.tareas.bulkPut(d.tareas); await db.sesiones.bulkPut(d.sesiones); await db.historial.bulkDelete(d.historial)
    await db.ajustes.put({ clave: 'borradas', valor: d.borradas }); await db.ajustes.delete('antesDeJuntar')
  })
  return true
}
