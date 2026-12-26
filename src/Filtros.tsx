// Piezas de filtro compartidas por la biblioteca y el panel lateral de la sesión.
import { VALORACIONES } from './plan'

export const cuenta = (xs: string[]) => Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])
export const alternar = (a: string[], v: string) => (a.includes(v) ? a.filter(x => x !== v) : [...a, v])

export function Grupo({ titulo, opciones, sel, onT }: { titulo: string; opciones: [string, number][]; sel: string[]; onT: (v: string) => void }) {
  if (!opciones.length) return null
  return <div><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-suave">{titulo}</h4>
    <div className="flex flex-wrap gap-1.5">{opciones.map(([v, n]) => <button key={v} aria-pressed={sel.includes(v)} className={'chip ' + (sel.includes(v) ? 'chip-on' : '')} onClick={() => onT(v)}>{v.replace(/_/g, ' ')} <span className="ml-1 opacity-60">{n}</span></button>)}</div></div>
}
export function FiltroValoracion({ valor, onCambiar }: { valor: string; onCambiar: (v: string) => void }) {
  return <label className="block text-xs text-suave">Cómo funcionó<select className="input mt-0.5" value={valor} onChange={e => onCambiar(e.target.value)}><option value="">Todas</option>{VALORACIONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
}
