// Lista de jugadores: vive solo en este dispositivo y en la copia de seguridad completa.
import { cambioPlantel } from './autocopia'
import { db, leerPlantel, uid, type Jugador, type Sesion } from './db'

export const guardarPlantel = async (p: Jugador[]) => { await db.ajustes.put({ clave: 'plantel', valor: p }); await cambioPlantel() }
/** Un jugador por línea; «(P)» al final lo marca como portero. Conserva el id de los que ya estaban. */
export function leerLista(texto: string, antes: Jugador[]): Jugador[] {
  const vistos = new Set<string>()
  return texto.split('\n').map(l => l.trim()).filter(Boolean).flatMap(l => {
    const portero = /\(p\)\s*$/i.test(l), nombre = l.replace(/\s*\(p\)\s*$/i, '').trim(), k = nombre.toLowerCase()
    if (!nombre || vistos.has(k)) return []; vistos.add(k)
    return [{ id: antes.find(j => j.nombre.toLowerCase() === k)?.id ?? uid(), nombre, portero }]
  })
}
export const escribirLista = (p: Jugador[]) => p.map(j => j.nombre + (j.portero ? ' (P)' : '')).join('\n')
export async function anadirAlPlantel(nuevos: Jugador[]) { const p = await leerPlantel(), hay = new Set(p.map(j => j.id)); await guardarPlantel([...p, ...nuevos.filter(j => !hay.has(j.id))]) }

/** Marca quién ha venido y ajusta los números de la sesión; quien falta sale también de los equipos. */
export function pasarLista(d: Sesion, ids: string[], plantel: Jugador[]) {
  const estan = plantel.filter(j => ids.includes(j.id))
  d.asistencia = estan.map(j => j.id); d.porteros = estan.filter(j => j.portero).length; d.jugadores = estan.length - d.porteros
  if (d.equipos) d.equipos = d.equipos.map(e => e.filter(id => d.asistencia!.includes(id)))
}
/** Reparto al azar: porteros en equipos distintos mientras se pueda y equipos con el mismo número (±1). */
export function repartir(estan: Jugador[], n: number, azar = Math.random): string[][] {
  const eq: string[][] = Array.from({ length: n }, () => [])
  const mezcla = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  for (const j of [...mezcla(estan.filter(x => x.portero)), ...mezcla(estan.filter(x => !x.portero))]) eq.reduce((a, b) => (b.length < a.length ? b : a)).push(j.id)
  return eq
}
/** Quita los nombres antes de compartir una sesión. */
export function sinNombres(s: Sesion): Sesion { const c = { ...s }; delete c.asistencia; delete c.equipos; return c }
