// Recorte de la sesión cuando hay menos tiempo de pista. Por tarea: minutos o, si va por series, número de series.
import type { Sesion, SesionTarea } from './db'
import { pasos } from './pista'
import { minSeries } from './series'

export type Recorte = Record<string, number>
export const minutosCon = (t: SesionTarea, v: number) => (t.series ? minSeries({ ...t.series, n: v }) : v)
export const valorActual = (t: SesionTarea) => (t.series ? t.series.n : t.duracionMin ?? 0)
export const minutosPausas = (s: Sesion) => pasos(s).reduce((a, p) => a + (p.t ? 0 : p.min), 0)
/** Quita de una en una (minuto o serie) a la tarea que conserva mayor parte de su tiempo. Ninguna baja de la mitad. */
export function proponerRecorte(s: Sesion, disponible: number): Recorte {
  const ts = s.bloques.flatMap(b => b.tareas).filter(t => valorActual(t) > 0), r: Recorte = Object.fromEntries(ts.map(t => [t.uid, valorActual(t)]))
  const min = (t: SesionTarea) => minutosCon(t, r[t.uid]), queda = (t: SesionTarea) => min(t) / minutosCon(t, valorActual(t))
  let sobra = ts.reduce((a, t) => a + min(t), 0) + minutosPausas(s) - disponible
  while (sobra > 0) {
    const c = ts.filter(t => r[t.uid] - 1 >= Math.ceil(valorActual(t) / 2) && minutosCon(t, r[t.uid] - 1) < min(t)).sort((a, b) => queda(b) - queda(a))[0]
    if (!c) break
    const antes = min(c); r[c.uid]--; sobra -= antes - min(c)
  }
  return r
}
export function aplicarRecorte(d: Sesion, r: Recorte) {
  for (const b of d.bloques) for (const t of b.tareas) {
    const v = r[t.uid]; if (v == null) continue
    if (t.series) t.series = { ...t.series, n: Math.max(1, v) }
    t.duracionMin = minutosCon(t, t.series ? t.series.n : v)
  }
}
