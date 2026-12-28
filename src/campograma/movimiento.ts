// Campograma con varias posiciones. La 1 son los propios elementos; cada fotograma guarda solo las fichas que se mueven
// respecto a la posición anterior, así que mover una ficha en la 1 arrastra las posiciones en que no cambia.
type Punto = { x: number; y: number }
export const MAX_POS = 4
export const nPos = (d: any): number => 1 + (d?.fotogramas?.length ?? 0)
export const tieneMovimiento = (d: any) => nPos(d) > 1

/** El diagrama tal como se ve en la posición k (0 = la primera). */
export function enPosicion(d: any, k: number): any {
  if (!k) return d
  const fs: Record<string, Punto>[] = (d.fotogramas ?? []).slice(0, k)
  return { ...d, elements: d.elements.map((e: any) => fs.reduce((p, f) => (f[e.id] ? { ...p, ...f[e.id] } : p), e)) }
}
/** Aplica un cambio hecho viendo la posición k: los movimientos van a ese fotograma; altas, bajas y colores, a todas. */
export function cambiarEnPosicion(d: any, k: number, p: any): any {
  if (!k || !p.elements) return { ...d, ...p }
  const porId = (es: any[]) => new Map<string, any>(es.map(e => [e.id, e]))
  const base = porId(d.elements), antes = porId(enPosicion(d, k - 1).elements), f: Record<string, Punto> = {}
  const elements = p.elements.map((e: any) => {
    const b = base.get(e.id), a = antes.get(e.id); if (!b) return e
    if (e.x !== a.x || e.y !== a.y) f[e.id] = { x: e.x, y: e.y }
    return { ...e, x: b.x, y: b.y }
  })
  return { ...d, ...p, elements, fotogramas: d.fotogramas.map((o: any, i: number) => (i === k - 1 ? f : o)) }
}
export const anadirPosicion = (d: any) => ({ ...d, fotogramas: [...(d.fotogramas ?? []), {}] })
/** Quita la posición k (≥ 1) sin mover las siguientes. */
export function quitarPosicion(d: any, k: number): any {
  const fs = [...d.fotogramas], [q] = fs.splice(k - 1, 1)
  if (fs[k - 1]) fs[k - 1] = { ...q, ...fs[k - 1] }
  return { ...d, fotogramas: fs }
}

const MUEVE = 1400, PARA = 600
/** Diagrama en el milisegundo `ms`. Se repite: tras la última posición vuelve a la primera. */
export function enInstante(d: any, ms: number): any {
  const n = nPos(d), tramo = MUEVE + PARA, k = Math.floor(ms / tramo) % n
  // Cada tramo empieza parado en la posición k y acaba en la siguiente; el último solo espera.
  const a = enPosicion(d, k), t = Math.max(0, (ms % tramo) - PARA) / MUEVE
  if (k === n - 1 || !t) return a
  const b = enPosicion(d, k + 1), s = t * t * (3 - 2 * t)
  return { ...a, elements: a.elements.map((e: any, i: number) => ({ ...e, x: e.x + (b.elements[i].x - e.x) * s, y: e.y + (b.elements[i].y - e.y) * s })) }
}
