// Tareas por series: «4 × 3 min, 1 min de descanso».
export interface Series { n: number; trabajo: number; descanso: number } // trabajo y descanso en minutos
export const segSeries = (x: Series) => Math.round((x.n * x.trabajo + (x.n - 1) * x.descanso) * 60)
export const minSeries = (x: Series) => Math.ceil(segSeries(x) / 60)
const coma = (v: number) => String(v).replace('.', ',')
export const textoSeries = (x: Series) => `${x.n} × ${coma(x.trabajo)}'${x.descanso ? ` (descanso ${coma(x.descanso)}')` : ''}`
export function validarSeries(x: any): Series | undefined {
  return Number.isInteger(x?.n) && x.n >= 1 && Number.isFinite(x.trabajo) && x.trabajo > 0 && Number.isFinite(x.descanso) && x.descanso >= 0 ? { n: x.n, trabajo: x.trabajo, descanso: x.descanso } : undefined
}
/** Serie en curso tras `pasado` segundos; null cuando ya han terminado todas. */
export function faseSerie(x: Series, pasado: number): { serie: number; descansa: boolean; quedan: number } | null {
  if (pasado >= segSeries(x)) return null
  const tr = x.trabajo * 60, ciclo = tr + x.descanso * 60, p = Math.max(0, pasado), i = Math.floor(p / ciclo), r = p - i * ciclo
  return { serie: i + 1, descansa: r >= tr, quedan: Math.ceil((r >= tr ? ciclo : tr) - r) }
}
