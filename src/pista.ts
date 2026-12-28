// Guion del modo pista: pasos (tareas y pausas), punto en el que se quedó cada sesión y retraso sobre lo previsto.
import type { Sesion, SesionTarea } from './db'
import { aMin } from './plan'
import { isoLocal } from './fecha'
import { segSeries } from './series'

export interface Paso { uid: string; bloque: string; min: number; t?: SesionTarea; seg: number; plan: number /* segundos que marca el cronómetro */ } // sin `t` es la pausa tras el bloque
export function pasos(s: Sesion): Paso[] {
  const out: Paso[] = []
  s.bloques.forEach((b, i) => {
    for (const t of b.tareas) out.push({ uid: t.uid, bloque: b.nombre, min: t.duracionMin ?? 0, t, seg: t.segReales ?? 0, plan: t.series ? segSeries(t.series) : (t.duracionMin ?? 0) * 60 })
    if (b.pausaMin && out.length && s.bloques.slice(i + 1).some(x => x.tareas.length)) out.push({ uid: b.uid, bloque: b.nombre, min: b.pausaMin, seg: b.pausaSegReales ?? 0, plan: b.pausaMin * 60 })
  })
  return out
}
/** Suma segundos reales al paso (tarea o pausa) con ese uid. */
export function acreditar(d: Sesion, uid: string, seg: number) {
  for (const b of d.bloques) {
    if (b.uid === uid) { b.pausaSegReales = (b.pausaSegReales ?? 0) + seg; return }
    const t = b.tareas.find(x => x.uid === uid); if (t) { t.segReales = (t.segReales ?? 0) + seg; return }
  }
}
export const borrarReales = (d: Sesion) => { for (const b of d.bloques) { delete b.pausaSegReales; for (const t of b.tareas) delete t.segReales } }

/** Cronómetro: parado guarda los segundos que quedan; en marcha, la hora a la que termina y desde cuándo corre. */
export interface Crono { uid: string; rest: number; fin: number | null; desde: number | null }
export const quedan = (c: Crono, ahora = Date.now()) => (c.fin == null ? c.rest : Math.ceil((c.fin - ahora) / 1000))

const CLAVE = 'ss.pista', VIGENCIA = 6 * 36e5
type Guardado = Crono & { ts: number }
const leer = (): Record<string, Guardado> => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}') } catch { return {} } }
const vigentes = (ahora: number) => Object.fromEntries(Object.entries(leer()).filter(([, g]) => ahora - g.ts < VIGENCIA))
export const puntoGuardado = (sid: string, ahora = Date.now()): Crono | undefined => vigentes(ahora)[sid]
export function guardarPunto(sid: string, c: Crono | null, ahora = Date.now()) {
  const m = vigentes(ahora); if (c) m[sid] = { ...c, ts: ahora }; else delete m[sid]
  try { localStorage.setItem(CLAVE, JSON.stringify(m)) } catch { /* sin espacio: solo se pierde el punto de reanudación */ }
}
/** Última sesión que se quedó a medias en las últimas horas. */
export const enCurso = (ahora = Date.now()) => Object.entries(vigentes(ahora)).sort((a, b) => b[1].ts - a[1].ts)[0]?.[0]

/** Minutos de retraso (+) o adelanto (−) con los que acabaría la sesión. null si no hay con qué comparar. */
export function desfase(s: Sesion, uid: string, rest: number, ahora = new Date()): number | null {
  const ps = pasos(s), i = ps.findIndex(p => p.uid === uid); if (i < 0) return null
  const ini = aMin(s.horaInicio), suma = (xs: Paso[]) => xs.reduce((a, p) => a + p.min, 0)
  if (ini != null && s.fecha === isoLocal(ahora)) {
    const d = ahora.getHours() * 60 + ahora.getMinutes() + ahora.getSeconds() / 60 + Math.max(0, rest) / 60 + suma(ps.slice(i + 1)) - (ini + suma(ps))
    if (Math.abs(d) < 180) return Math.round(d)
  }
  const hechos = ps.slice(0, i).filter(p => p.seg)
  return hechos.length || rest < 0 ? Math.round(hechos.reduce((a, p) => a + p.seg / 60 - p.min, 0) + Math.max(0, -rest) / 60) : null
}
