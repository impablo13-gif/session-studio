import type { Tarea } from './db'
import { alternativas } from './sinonimos'
import { jugadoresNecesarios } from './plan'
export const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const formato = (t: Tarea) => { const m = norm(t.nombre).match(/(\d)\s*(?:vs|v)\s*(\d)/); return m ? `${m[1]} vs ${m[2]}` : '' }
export interface Filtros { q: string; secciones: string[]; estados: string[]; etiquetas: string[]; formatos: string[]; soloGrafico: boolean; soloFav: boolean; verArchivadas: boolean; verDuplicadas: boolean; durMin: number | null; durMax: number | null; material: string; jugMax: number | null }
export const sinFiltros: Filtros = { q: '', secciones: [], estados: [], etiquetas: [], formatos: [], soloGrafico: false, soloFav: false, verArchivadas: false, verDuplicadas: false, durMin: null, durMax: null, material: '', jugMax: null }
export const nFiltros = (f: Filtros) => f.secciones.length + f.estados.length + f.etiquetas.length + f.formatos.length + +f.soloGrafico + +f.soloFav + +f.verArchivadas + +f.verDuplicadas + +(f.durMin != null) + +(f.durMax != null) + +!!f.material.trim() + +(f.jugMax != null)

const campos: [keyof Tarea, number][] = [['nombre', 6], ['objetivos', 3], ['descripcion', 1.5], ['observaciones', 1], ['reglas', 1], ['consignas', 1], ['variables', 1], ['progresiones', 1], ['material', 1], ['jugadores', 1]]
/** Las palabras poco frecuentes en la biblioteca pesan más ("pivote" distingue más que "jugadores"). */
function rareza(ts: Tarea[], toks: string[]) {
  const m = new Map<string, number>(), docs = ts.map(t => norm(campos.map(([k]) => String(t[k] ?? '')).join(' ')))
  for (const tk of toks) { const df = docs.reduce((n, d) => n + +d.includes(tk), 0); m.set(tk, 0.5 + Math.log(1 + docs.length / (1 + df)) / 2) }
  return m
}
export function buscar(ts: Tarea[], f: Filtros): Tarea[] {
  const toks = norm(f.q).split(/\s+/).filter(Boolean)
  const out: [Tarea, number][] = []
  const idf = toks.length ? rareza(ts, toks) : new Map<string, number>()
  for (const t of ts) {
    if (t.archivada && !f.verArchivadas) continue
    if (t.estado === 'duplicada' && !f.verDuplicadas) continue
    if (f.secciones.length && !f.secciones.includes(t.seccion || '—')) continue
    if (f.estados.length && !f.estados.includes(t.estado)) continue
    if (f.etiquetas.length && !f.etiquetas.every(e => t.etiquetas.includes(e))) continue
    if (f.formatos.length && !f.formatos.includes(formato(t))) continue
    if (f.soloGrafico && !t.grafico) continue
    if (f.soloFav && !t.favorita) continue
    if (f.durMin != null && (t.duracionMin ?? -1) < f.durMin) continue
    if (f.durMax != null && (t.duracionMin ?? 1e9) > f.durMax) continue
    if (f.material.trim() && !norm(t.material).includes(norm(f.material.trim()))) continue
    // Sin dato de jugadores no se excluye: mejor mostrarla que ocultar una tarea válida.
    if (f.jugMax != null) { const n = jugadoresNecesarios(t); if (n != null && n > f.jugMax) continue }
    let score = 0
    if (toks.length) {
      const hay = campos.map(([k, w]) => [norm(String(t[k] ?? '')), w] as const).concat([[norm(t.etiquetas.join(' ')), 4]])
      let ok = true
      for (const tk of toks) { const alts = alternativas(tk); let s = 0; for (const [h, w] of hay) { if (h.includes(tk)) s += w; else if (alts.some(a => h.includes(a))) s += w * 0.6 } if (!s) { ok = false; break } score += s * (idf.get(tk) ?? 1) }
      if (!ok) continue
    }
    out.push([t, score])
  }
  return out.sort((a, b) => b[1] - a[1] || b[0].modificada - a[0].modificada).map(x => x[0])
}

/** Candidatos para un hueco de sesión: primero coincidencia de todas las palabras; si hay pocos, completa con coincidencias parciales. */
export function candidatos(ts: Tarea[], consulta: string, seccion: string, excluir: Set<string>, n = 5): Tarea[] {
  const ok = (t: Tarea) => !excluir.has(t.id) && t.descripcion.length > 40 && (!seccion || t.seccion === seccion || !t.seccion)
  const base = ts.filter(ok)
  const out = buscar(base, { ...sinFiltros, q: consulta })
  if (out.length >= n) return out.slice(0, n)
  const vistos = new Set(out.map(t => t.id))
  const parcial = norm(consulta).split(/\s+/).filter(w => w.length > 2).flatMap(w => buscar(base, { ...sinFiltros, q: w })).filter(t => !vistos.has(t.id))
  const cuenta = new Map<string, number>(); for (const t of parcial) cuenta.set(t.id, (cuenta.get(t.id) ?? 0) + 1)
  const uniq = [...new Map(parcial.map(t => [t.id, t])).values()].sort((a, b) => cuenta.get(b.id)! - cuenta.get(a.id)!)
  return [...out, ...uniq].slice(0, n)
}
