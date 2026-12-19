import type { Sesion, Tarea } from './db'

export const aMin = (h?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(h ?? ''); return m ? +m[1] * 60 + +m[2] : null }
export const aHora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export interface Tramo { ini: string; fin: string }
/** Hora prevista de cada bloque y tarea a partir de la hora de inicio; las pausas (cambios, agua) retrasan el bloque siguiente. */
export function horario(s: Sesion): { bloques: Record<string, Tramo>; tareas: Record<string, Tramo> } | null {
  let c = aMin(s.horaInicio); if (c == null) return null
  const bloques: Record<string, Tramo> = {}, tareas: Record<string, Tramo> = {}
  for (const b of s.bloques) {
    const b0 = c
    for (const t of b.tareas) { const t0 = c; c += t.duracionMin ?? 0; tareas[t.uid] = { ini: aHora(t0), fin: aHora(c) } }
    bloques[b.uid] = { ini: aHora(b0), fin: aHora(c) }; c += b.pausaMin ?? 0
  }
  return { bloques, tareas }
}
/** Jugadores que pide la tarea, por su formato ("4 vs 4" → 8) o por el texto "10 jugadores". Es una estimación. */
export function jugadoresNecesarios(t: Tarea): number | null {
  const f = t.nombre.match(/(\d)\s*(?:vs|v)\s*(\d)/i); if (f) return +f[1] + +f[2]
  const j = t.jugadores.match(/(\d+)\s*jugadores/i); return j ? +j[1] : null
}
export function avisoAsistencia(t: Tarea, jugadores: number | null | undefined, porteros: number | null | undefined): string | null {
  const n = jugadoresNecesarios(t)
  if (n != null && jugadores != null && jugadores < n) return `pide unos ${n} jugadores y hay ${jugadores}`
  if (porteros === 0 && /portero/i.test(t.nombre + ' ' + t.jugadores)) return 'usa portero y no hay porteros'
  return null
}
export const INTENSIDADES = ['descarga', 'baja', 'media', 'alta', 'partido'] as const

/** Uso de cada tarea en sesiones (no plantillas): veces, última fecha y notas posteriores. */
export interface Uso { veces: number; ultima: string; notas: { fecha: string; sesion: string; nota: string }[] }
export function usoPorTarea(sesiones: Sesion[]): Map<string, Uso> {
  const m = new Map<string, Uso>()
  for (const s of sesiones) { if (s.plantilla) continue
    for (const b of s.bloques) for (const t of b.tareas) { const id = t.tareaId ?? t.snapshot.id, u = m.get(id) ?? { veces: 0, ultima: '', notas: [] }
      u.veces++; if (s.fecha > u.ultima) u.ultima = s.fecha; if (t.nota?.trim()) u.notas.push({ fecha: s.fecha, sesion: s.nombre, nota: t.nota.trim() }); m.set(id, u) } }
  for (const u of m.values()) u.notas.sort((a, b) => b.fecha.localeCompare(a.fecha))
  return m
}
export const diasDesde = (iso: string) => { const h = new Date(); h.setHours(12, 0, 0, 0); return Math.max(0, Math.round((h.getTime() - new Date(iso + 'T12:00:00').getTime()) / 864e5)) }
