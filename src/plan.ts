import type { Sesion, Tarea, Valoracion } from './db'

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
  // «tras 1 vs 1» describe una acción, no el formato. Si hay varios formatos («… (5 vs 5 + porteros)») manda el mayor.
  const f = [...t.nombre.matchAll(/(?<!tras )(?<!\d)(\d)\s*(?:vs|v)\s*(\d)/gi)].map(m => +m[1] + +m[2])
  if (f.length) { const c = t.nombre.match(/\+\s*(\d|un|dos)\s*comod[ií]n(?:es)?(?:\s*\([^)]*\))?(\s*por equipo)?/i); if (c) f[0] += (+c[1] || (c[1].toLowerCase() === 'dos' ? 2 : 1)) * (c[2] ? 2 : 1); return Math.max(...f) }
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
export interface Uso { veces: number; ultima: string; valoracion?: Valoracion; fechaValoracion?: string; notas: { fecha: string; sesion: string; nota: string }[] }
export function usoPorTarea(sesiones: Sesion[]): Map<string, Uso> {
  const m = new Map<string, Uso>()
  for (const s of sesiones) { if (s.plantilla) continue
    for (const b of s.bloques) for (const t of b.tareas) { const id = t.tareaId ?? t.snapshot.id, u = m.get(id) ?? { veces: 0, ultima: '', notas: [] }
      u.veces++; if (s.fecha > u.ultima) u.ultima = s.fecha; if (t.valoracion && s.fecha >= (u.fechaValoracion ?? '')) { u.valoracion = t.valoracion; u.fechaValoracion = s.fecha } if (t.nota?.trim()) u.notas.push({ fecha: s.fecha, sesion: s.nombre, nota: t.nota.trim() }); m.set(id, u) } }
  for (const u of m.values()) u.notas.sort((a, b) => b.fecha.localeCompare(a.fecha))
  return m
}
export const diasDesde = (iso: string) => { const h = new Date(); h.setHours(12, 0, 0, 0); return Math.max(0, Math.round((h.getTime() - new Date(iso + 'T12:00:00').getTime()) / 864e5)) }

/** Fecha ISO desplazada n días (mediodía para no saltar por el cambio de hora). */
export const sumarDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
/** Sesión en texto plano para mandarla por WhatsApp o correo al cuerpo técnico. */
export function textoSesion(s: Sesion): string {
  const h = horario(s)
  const cab = [s.fecha.split('-').reverse().join('/'), s.horaInicio, s.lugar, s.equipo].filter(Boolean).join(' · ')
  const bloques = s.bloques.filter(b => b.tareas.length).map(b => `\n*${b.nombre}*\n` + b.tareas.map(t => `• ${h?.tareas[t.uid] ? h.tareas[t.uid].ini + ' ' : ''}${t.snapshot.nombre || '(sin nombre)'}${t.duracionMin != null ? ` (${t.duracionMin}')` : ''}`).join('\n'))
  return [`*${s.nombre || 'Sesión'}*`, cab, s.objetivoPrincipal && `Objetivo: ${s.objetivoPrincipal}`].filter(Boolean).join('\n') + (bloques.length ? '\n' + bloques.join('\n') : '')
}

export const VALORACIONES: [Valoracion, string][] = [['repetir', 'Repetir'], ['cambiar', 'Cambiar'], ['descartar', 'Descartar']]
/** Orden en la biblioteca: lo que funcionó arriba, lo descartado al final. */
export const ordenValoracion = (v?: Valoracion) => (v === 'repetir' ? -1 : v === 'descartar' ? 1 : 0)

const llano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const palabras = (t: Tarea) => new Set(llano(t.nombre + ' ' + t.objetivos + ' ' + t.etiquetas.join(' ')).split(/[^a-z]+/).filter(w => w.length > 4))
/** Tareas parecidas que sí salen con la gente que hay. Solo propone las que dicen cuántos jugadores piden. */
export function alternativasPara(todas: Tarea[], original: Tarea, jugadores: number, porteros: number | null | undefined, excluir: Set<string>, usos: Map<string, Uso> = new Map(), n = 3): Tarea[] {
  const base = palabras(original)
  return todas.filter(t => !t.archivada && t.estado !== 'duplicada' && t.id !== original.id && !excluir.has(t.id) && usos.get(t.id)?.valoracion !== 'descartar'
      && (!original.seccion || t.seccion === original.seccion) && jugadoresNecesarios(t) != null && !avisoAsistencia(t, jugadores, porteros))
    .map(t => ({ t, p: [...palabras(t)].filter(w => base.has(w)).length * 3 + (jugadoresNecesarios(t)! / Math.max(1, jugadores)) * 4 - Math.abs((t.duracionMin ?? 0) - (original.duracionMin ?? 0)) / 10 - ordenValoracion(usos.get(t.id)?.valoracion) * 3 + (t.grafico ? 1 : 0) }))
    .sort((a, b) => b.p - a.p).slice(0, n).map(x => x.t)
}

/** Contenidos reconocidos por palabras clave: es una estimación, no una clasificación. */
const TEMAS: [string, RegExp][] = [['Salida de presión', /salida|presion/], ['Finalización', /finaliz|remate|tiro/], ['Transiciones', /transici|contraataq|repliegue/], ['Defensa', /defen|marcaje|cobertura|basculaci/], ['Estrategia (ABP)', /corner|saque de banda|estrategia|\babp\b/], ['Portero-jugador', /portero.?jugador|5 ?(x|vs|v) ?4/], ['Superioridades', /superioridad|\b[234] ?(x|vs|v) ?[123]\b/], ['Posesión', /rondo|posesi|conservaci/]]
export const TEMAS_BASE = TEMAS.map(([n]) => n)
export const temasDe = (t: Tarea) => { if (t.temas) return t.temas; const x = llano(t.nombre + ' ' + t.objetivos + ' ' + t.etiquetas.join(' ')); return TEMAS.filter(([, re]) => re.test(x)).map(([n]) => n) }
/** Contenidos sin trabajar desde hace `dias` o más antes de `hoy` (ultima vacía = en ninguna sesión guardada). */
export function sinTocar(sesiones: Sesion[], hoy: string, dias = 21, biblioteca: Tarea[] = []): { tema: string; ultima: string }[] {
  // Lo editado en la ficha manda sobre la copia guardada dentro de la sesión.
  const manual = new Map(biblioteca.filter(t => t.temas).map(t => [t.id, t.temas!]))
  const ult = new Map<string, string>()
  for (const s of sesiones) { if (s.plantilla || s.fecha > hoy) continue; for (const b of s.bloques) for (const t of b.tareas) for (const x of manual.get(t.tareaId ?? '') ?? temasDe(t.snapshot)) if (s.fecha > (ult.get(x) ?? '')) ult.set(x, s.fecha) }
  const limite = sumarDias(hoy, -dias)
  return [...new Set([...TEMAS_BASE, ...[...manual.values()].flat()])].map(tema => ({ tema, ultima: ult.get(tema) ?? '' })).filter(x => x.ultima <= limite).sort((a, b) => a.ultima.localeCompare(b.ultima))
}

/** "Partido" o "MD-n" respecto al siguiente partido (sesión con intensidad «partido»), si está a una semana o menos. */
export function diaPartido(sesiones: Sesion[], fecha: string): string | null {
  const p = sesiones.filter(s => !s.plantilla && s.intensidad === 'partido' && s.fecha >= fecha).map(s => s.fecha).sort()[0]
  if (!p) return null
  const n = Math.round((Date.parse(p) - Date.parse(fecha)) / 864e5)
  return n === 0 ? 'Partido' : n <= 7 ? `MD-${n}` : null
}
