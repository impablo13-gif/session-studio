import type { Sesion, Tarea, Valoracion } from './db'
import { hoyISO, isoLocal } from './fecha'
import { textoSeries } from './series'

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
  if (t.jugMin != null) return t.jugMin
  // «tras 1 vs 1» describe una acción, no el formato. Si hay varios formatos («… (5 vs 5 + porteros)») manda el mayor.
  const f = [...t.nombre.matchAll(/(?<!tras )(?<!\d)(\d)\s*(?:vs|v)\s*(\d)/gi)].map(m => +m[1] + +m[2])
  if (f.length) { const c = t.nombre.match(/\+\s*(\d|un|dos)\s*comod[ií]n(?:es)?(?:\s*\([^)]*\))?(\s*por equipo)?/i); if (c) f[0] += (+c[1] || (c[1].toLowerCase() === 'dos' ? 2 : 1)) * (c[2] ? 2 : 1); return Math.max(...f) }
  const j = t.jugadores.match(/(\d+)\s*jugadores/i); return j ? +j[1] : null
}
/** ¿Sale con n jugadores? null = la tarea no lo indica. */
export function encaja(t: Tarea, n: number): boolean | null {
  const min = jugadoresNecesarios(t); if (min == null && t.jugMax == null) return null
  return n >= (min ?? 0) && (t.jugMax == null || n <= t.jugMax)
}
/** «8 a 10 jugadores» o, si sale del nombre o del texto, «8 jugadores (estimado)». */
export function textoJugadores(t: Tarea): string {
  if (t.jugMin != null || t.jugMax != null) return t.jugMin === t.jugMax ? `${t.jugMin} jugadores` : t.jugMax == null ? `desde ${t.jugMin} jugadores` : t.jugMin == null ? `hasta ${t.jugMax} jugadores` : `${t.jugMin} a ${t.jugMax} jugadores`
  const n = jugadoresNecesarios(t); return n == null ? '' : `${n} jugadores (estimado)`
}
export function avisoAsistencia(t: Tarea, jugadores: number | null | undefined, porteros: number | null | undefined): string | null {
  const n = jugadoresNecesarios(t)
  if (n != null && jugadores != null && jugadores < n) return `pide unos ${n} jugadores y hay ${jugadores}`
  if (t.jugMax != null && jugadores != null && jugadores > t.jugMax) return `es para ${t.jugMax} jugadores como máximo y hay ${jugadores}`
  if (porteros === 0 && /portero/i.test(t.nombre + ' ' + t.jugadores)) return 'usa portero y no hay porteros'
  return null
}
export const INTENSIDADES = ['descarga', 'baja', 'media', 'alta', 'partido'] as const

/** Lo que hay que tener a la vista en la pista (reglas, consignas) y lo secundario. */
export function detalles(t: Tarea) {
  const x = (v?: string) => (v ?? '').trim()
  return { reglas: x(t.reglas), consignas: x(t.consignas), otros: ([['Variantes', x(t.variables)], ['Progresiones', x(t.progresiones)], ['Regresiones', x(t.regresiones)], ['Material', x(t.material)]] as [string, string][]).filter(o => o[1]) }
}
export const listaDetalles = (t: Tarea): [string, string][] => { const d = detalles(t); return ([['Reglas', d.reglas], ['Consignas', d.consignas]] as [string, string][]).filter(o => o[1]).concat(d.otros) }
/** Minutos cronometrados, redondeados; null si no se midió. */
export const minReales = (seg?: number) => (seg ? Math.max(1, Math.round(seg / 60)) : null)
/** Uso de cada tarea en sesiones (no plantillas) hasta hoy: veces, última fecha y notas. Lo programado va aparte, en `proxima`. */
export interface Uso { veces: number; ultima: string; proxima?: string; valoracion?: Valoracion; fechaValoracion?: string; notas: { fecha: string; sesion: string; nota: string }[] }
export function usoPorTarea(sesiones: Sesion[], hoy = hoyISO()): Map<string, Uso> {
  const m = new Map<string, Uso>()
  for (const s of sesiones) { if (s.plantilla) continue
    for (const b of s.bloques) for (const t of b.tareas) { const id = t.tareaId ?? t.snapshot.id, u = m.get(id) ?? { veces: 0, ultima: '', notas: [] }
      if (s.fecha > hoy) { if (!u.proxima || s.fecha < u.proxima) u.proxima = s.fecha; m.set(id, u); continue }
      u.veces++; if (s.fecha > u.ultima) u.ultima = s.fecha; if (t.valoracion && s.fecha >= (u.fechaValoracion ?? '')) { u.valoracion = t.valoracion; u.fechaValoracion = s.fecha } if (t.nota?.trim()) u.notas.push({ fecha: s.fecha, sesion: s.nombre, nota: t.nota.trim() }); m.set(id, u) } }
  for (const u of m.values()) u.notas.sort((a, b) => b.fecha.localeCompare(a.fecha))
  return m
}
export const diasDesde = (iso: string) => { const h = new Date(); h.setHours(12, 0, 0, 0); return Math.max(0, Math.round((h.getTime() - new Date(iso + 'T12:00:00').getTime()) / 864e5)) }

/** Fecha ISO desplazada n días (mediodía para no saltar por el cambio de hora). */
export const sumarDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoLocal(d) }
/** Lunes de la semana de esa fecha. */
export const lunes = (iso: string) => { const d = new Date((iso || hoyISO()) + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoLocal(d) }
/** Enlace de vídeo que se puede abrir, o null. Solo http(s): lo demás (javascript:, data:) se descarta. */
export function enlaceVideo(v?: string): string | null {
  const x = (v ?? '').trim(); if (!x) return null
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(x) ? x : 'https://' + x); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null } catch { return null }
}
/** Sesión en texto plano para mandarla por WhatsApp o correo al cuerpo técnico. */
export function textoSesion(s: Sesion): string {
  const h = horario(s)
  const cab = [s.fecha.split('-').reverse().join('/'), s.horaInicio, s.lugar, s.equipo].filter(Boolean).join(' · ')
  const bloques = s.bloques.filter(b => b.tareas.length).map(b => `\n*${b.nombre}*\n` + b.tareas.map(t => `• ${h?.tareas[t.uid] ? h.tareas[t.uid].ini + ' ' : ''}${t.snapshot.nombre || '(sin nombre)'}${t.duracionMin != null ? ` (${t.duracionMin}'${t.series ? `, ${textoSeries(t.series)}` : ''})` : ''}`).join('\n'))
  return [`*${s.nombre || 'Sesión'}*`, cab, s.objetivoPrincipal && `Objetivo: ${s.objetivoPrincipal}`, materialDe(s) && `Material: ${materialDe(s)}`].filter(Boolean).join('\n') + (bloques.length ? '\n' + bloques.join('\n') : '')
}

export const VALORACIONES: [Valoracion, string][] = [['repetir', 'Repetir'], ['cambiar', 'Cambiar'], ['descartar', 'Descartar']]
/** Filtros que dependen del uso: sin usar en 30 días y valoración de la última vez. */
export const pasaUso = (u: Uso | undefined, sinUsar: boolean, valoracion: string) => (!sinUsar || !u?.ultima || diasDesde(u.ultima) > 30) && (!valoracion || u?.valoracion === valoracion)
/** Orden en la biblioteca: lo que funcionó arriba, lo descartado al final. */
export const ordenValoracion = (v?: Valoracion) => (v === 'repetir' ? -1 : v === 'descartar' ? 1 : 0)

const llano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const palabras = (t: Tarea) => new Set(llano(t.nombre + ' ' + t.objetivos + ' ' + t.etiquetas.join(' ')).split(/[^a-z]+/).filter(w => w.length > 4))
/** Tareas parecidas que sí salen con la gente que hay. Solo propone las que dicen cuántos jugadores piden. */
export function alternativasPara(todas: Tarea[], original: Tarea, jugadores: number, porteros: number | null | undefined, excluir: Set<string>, usos: Map<string, Uso> = new Map(), n = 3): Tarea[] {
  const base = palabras(original)
  return todas.filter(t => !t.archivada && t.estado !== 'duplicada' && t.id !== original.id && !excluir.has(t.id) && usos.get(t.id)?.valoracion !== 'descartar'
      && (!original.seccion || t.seccion === original.seccion) && encaja(t, jugadores) && !avisoAsistencia(t, jugadores, porteros))
    .map(t => ({ t, p: [...palabras(t)].filter(w => base.has(w)).length * 3 + ((jugadoresNecesarios(t) ?? 0) / Math.max(1, jugadores)) * 4 - Math.abs((t.duracionMin ?? 0) - (original.duracionMin ?? 0)) / 10 - ordenValoracion(usos.get(t.id)?.valoracion) * 3 + (t.grafico ? 1 : 0) }))
    .sort((a, b) => b.p - a.p).slice(0, n).map(x => x.t)
}

/** Contenidos reconocidos por palabras clave: es una estimación, no una clasificación. */
const TEMAS: [string, RegExp][] = [['Salida de presión', /salida|presion/], ['Finalización', /finaliz|remate|tiro/], ['Transiciones', /transici|contraataq|repliegue/], ['Defensa', /defen|marcaje|cobertura|basculaci/], ['Estrategia (ABP)', /corner|saque de banda|estrategia|\babp\b/], ['Portero-jugador', /portero.?jugador|5 ?(x|vs|v) ?4/], ['Superioridades', /superioridad|\b[234] ?(x|vs|v) ?[123]\b/], ['Posesión', /rondo|posesi|conservaci/]]
export const TEMAS_BASE = TEMAS.map(([n]) => n)
export const temasDe = (t: Tarea) => { if (t.temas) return t.temas; const x = llano(t.nombre + ' ' + t.objetivos + ' ' + t.etiquetas.join(' ')); return TEMAS.filter(([, re]) => re.test(x)).map(([n]) => n) }
/** Minutos previstos por contenido. Una tarea con varios contenidos suma en cada uno, así que pueden pasar del total. */
export function minutosPorTema(ss: Sesion[], biblioteca: Tarea[] = []) {
  const manual = new Map(biblioteca.filter(t => t.temas).map(t => [t.id, t.temas!])), temas = new Map<string, number>()
  let total = 0, sin = 0, varios = false
  for (const s of ss) for (const b of s.bloques) for (const t of b.tareas) {
    const m = t.duracionMin ?? 0, ts = manual.get(t.tareaId ?? '') ?? temasDe(t.snapshot); if (!m) continue
    total += m; if (!ts.length) sin += m; if (ts.length > 1) varios = true
    for (const x of ts) temas.set(x, (temas.get(x) ?? 0) + m)
  }
  return { total, sin, varios, temas: [...temas].sort((a, b) => b[1] - a[1]) }
}

const MATERIAL: [string, RegExp][] = [['balones', /\bbalon(es)?\b/], ['conos', /\bconos?\b/], ['petos', /\bpetos?\b/], ['picas', /\bpicas\b/], ['aros', /\baros?\b/], ['vallas', /\bvallas?\b/], ['miniporterías', /\b(mini ?porterias?|porterias? pequenas?)\b/], ['escalera de coordinación', /\bescaleras?\b/], ['cuerdas', /\b(cuerdas?|combas?)\b/], ['colchonetas', /\bcolchonetas?\b/], ['gomas', /\bgomas\b/]]
/** Material que piden las tareas: lo escrito en su campo y, si falta, lo que se menciona en el texto (estimado). */
export function materialAuto(s: Sesion): { texto: string; estimado: boolean } {
  const m = new Map<string, string>(); let estimado = false
  const ts = s.bloques.flatMap(b => b.tareas)
  for (const t of ts) for (const x of (t.snapshot.material ?? '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean)) if (!m.has(llano(x))) m.set(llano(x), x)
  const escrito = [...m.keys()].join(' ')
  for (const t of ts) { if ((t.snapshot.material ?? '').trim()) continue
    const x = llano(`${t.snapshot.descripcion} ${t.snapshot.reglas ?? ''} ${t.adaptacion}`)
    for (const [n, re] of MATERIAL) if (re.test(x) && !re.test(escrito) && !m.has(llano(n))) { m.set(llano(n), n); estimado = true } }
  return { texto: [...m.values()].join(', '), estimado }
}
/** Texto para hojas y exportaciones: lo que escribió el entrenador o, si no lo tocó, lo reunido de las tareas. */
export function materialDe(s: Sesion): string { if (s.material != null) return s.material.trim(); const a = materialAuto(s); return a.texto + (a.estimado ? ' (estimado)' : '') }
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
