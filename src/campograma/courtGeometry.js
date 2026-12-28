// Sistema de coordenadas del campograma: la pista del club (la de las fotos de las tareas) en 400x212.
// "half" recorta ese espacio y "orientation" gira la pista 90º. Los elementos guardan su posición
// como % (0-100) del recorte visible.

export const BASE_W = 400
export const BASE_H = 212
/** Líneas de banda y fondo dentro del dibujo (club/pista.jpg, 1600x1200, estirada a BASE_W x BASE_H). */
export const LINEAS = { x: 23, y: 13.6, w: 356.75, h: 190.1 }

function cropRect(half) {
  if (half === 'izquierda') return [0, 0, 200, BASE_H]
  if (half === 'derecha') return [200, 0, 200, BASE_H]
  return [0, 0, BASE_W, BASE_H]
}

/** Lo que se ve: en media pista asoma un poco la otra mitad, para que salga entera la línea de medio campo. */
const ASOMA = 13
export function vistaRect(half) {
  if (half === 'izquierda') return [0, 0, 200 + ASOMA, BASE_H]
  if (half === 'derecha') return [200 - ASOMA + 2, 0, 200 + ASOMA - 2, BASE_H]
  return [0, 0, BASE_W, BASE_H]
}

/** `viewBox`: el recorte al que se refieren los % de las piezas. `vista`: lo que se dibuja (algo mayor en media pista). */
export function getCourtGeometry(orientation, half) {
  const caja = ([x, y, w, h]) => (orientation === 'vertical' ? [y, BASE_W - x - w, h, w] : [x, y, w, h])
  const vista = caja(vistaRect(half))
  return { viewBox: caja(cropRect(half)).join(' '), vista: vista.join(' '), aspect: vista[2] / vista[3] }
}

/** % del recorte -> unidades del dibujo, y al revés. */
const recorte = (d) => getCourtGeometry(d.orientation, d.half).viewBox.split(' ').map(Number)
export function aUnidades(d, p) {
  const [x, y, w, h] = recorte(d)
  return { x: x + (p.x / 100) * w, y: y + (p.y / 100) * h }
}
export function aPorcentaje(d, p) {
  const [x, y, w, h] = recorte(d)
  return { x: ((p.x - x) / w) * 100, y: ((p.y - y) / h) * 100 }
}
export function seVe(d, p) {
  const [x, y, w, h] = getCourtGeometry(d.orientation, d.half).vista.split(' ').map(Number), u = aUnidades(d, p)
  return u.x >= x && u.x <= x + w && u.y >= y && u.y <= y + h
}

/** Las porterías pintadas en la pista que se ven: centro de la línea de gol y hacia dónde se abre. */
export function porteriasPista(d) {
  const cy = LINEAS.y + LINEAS.h / 2, [vx, , vw] = vistaRect(d.half)
  return [{ x: LINEAS.x, y: cy, dx: 1, dy: 0 }, { x: LINEAS.x + LINEAS.w, y: cy, dx: -1, dy: 0 }]
    .filter((m) => m.x > vx && m.x < vx + vw)
    .map((m) => (d.orientation === 'vertical' ? { x: m.y, y: BASE_W - m.x, dx: 0, dy: -m.dx } : m))
}

/** Cambia orientación o espacio dejando cada pieza en el mismo punto de la pista. */
export function cambiarEspacio(d, cambio) {
  const n = { ...d, ...cambio }, gira = n.orientation !== d.orientation
  const punto = (p) => {
    let u = aUnidades(d, p)
    if (gira) u = n.orientation === 'vertical' ? { x: u.y, y: BASE_W - u.x } : { x: BASE_W - u.y, y: u.x }
    return aPorcentaje(n, u)
  }
  const giro = gira ? (n.orientation === 'vertical' ? -90 : 90) : 0
  return {
    ...n,
    elements: d.elements.map((e) => ({ ...e, ...punto(e), rotation: e.type === 'texto' ? e.rotation : (e.rotation || 0) + giro })),
    arrows: d.arrows.map((a) => ({ ...a, points: a.points.map(punto) })),
    zones: d.zones.map((z) => {
      const a = punto(z), b = punto({ x: z.x + z.w, y: z.y + z.h })
      return { ...z, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
    }),
    ...(d.fotogramas && { fotogramas: d.fotogramas.map((f) => Object.fromEntries(Object.entries(f).map(([id, p]) => [id, { ...p, ...punto(p) }]))) }),
  }
}

/** Puntos de una flecha (en unidades del dibujo) recortados al borde de las fichas, para que se vea la punta. */
export function flechaVisible(d, a) {
  const pts = a.points.map((p) => aUnidades(d, p)), sep = 11
  const fichas = d.elements.filter((e) => e.type === 'jugador' || e.type === 'portero').map((e) => aUnidades(d, e))
  const recorta = (i, j) => {
    const p = pts[i], q = pts[j], f = fichas.find((c) => Math.hypot(c.x - p.x, c.y - p.y) < 9), l = Math.hypot(q.x - p.x, q.y - p.y)
    if (f && l > 2 * sep + 6) pts[i] = { x: p.x + ((q.x - p.x) * sep) / l, y: p.y + ((q.y - p.y) * sep) / l }
  }
  const n = pts.length - 1
  recorta(0, 1); recorta(n, n - 1)
  return pts
}

/** La otra pista (assets/court-horizontal.jpg, 1600x922; líneas 15–1585 × 13–907), colocada para que sus líneas
 *  caigan donde las del club: cambiar de pista no mueve las piezas. */
const ancho = (LINEAS.w * 1600) / 1570, alto = (LINEAS.h * 922) / 894
export const PISTA_NOIA = { x: LINEAS.x - (15 / 1600) * ancho, y: LINEAS.y - (13 / 922) * alto, w: ancho, h: alto, borde: '#2f2b29' }

/** El reconocimiento de fotos a veces marca dos veces la misma ficha: quita las del mismo color casi encima. */
const sinDobles = (els, vertical) => els.filter((e, i) => e.type !== 'jugador' || !els.slice(0, i).some((o) =>
  o.type === 'jugador' && o.color === e.color && Math.hypot((e.x - o.x) * (vertical ? 2 : 4), (e.y - o.y) * (vertical ? 4 : 2)) < 6))

/** Los esquemas sin `pista: 'club'` se dibujaron sobre la pista antigua: recoloca sus puntos en la del club. */
export function aPistaClub(d) {
  if (!d || d.pista === 'club') return d
  const vertical = d.orientation === 'vertical'
  const [x0, , w0] = d.half === 'izquierda' ? [0, 0, 200] : d.half === 'derecha' ? [200, 0, 200] : [0, 0, BASE_W]
  const vb = getCourtGeometry(d.orientation, d.half).viewBox.split(' ').map(Number)
  const punto = (p) => {
    // % antiguo -> unidades de la pista antigua (400x200; líneas X 3.75-396.25, Y -12-211.25)
    let X = x0 + (p.x / 100) * w0, Y = (p.y / 100) * 200
    // en vertical la vista antigua era: x = % de 200, y = % de w0 empezando en 400 - w0 - x0
    if (vertical) [X, Y] = [400 - (400 - x0 - w0 + (p.y / 100) * w0), (p.x / 100) * 200]
    let nx = LINEAS.x + ((X - 3.75) / 392.5) * LINEAS.w, ny = LINEAS.y + ((Y + 12) / 223.25) * LINEAS.h
    if (vertical) [nx, ny] = [ny, BASE_W - nx]
    const pct = (v, o, l) => Math.max(0, Math.min(100, ((v - o) / l) * 100))
    return { x: pct(nx, vb[0], vb[2]), y: pct(ny, vb[1], vb[3]) }
  }
  return {
    ...d,
    pista: 'club',
    elements: (d.detectado ? sinDobles(d.elements ?? [], vertical) : d.elements ?? []).map((e) => ({ ...e, ...punto(e) })),
    arrows: (d.arrows ?? []).map((a) => ({ ...a, points: a.points.map(punto) })),
    zones: (d.zones ?? []).map((z) => {
      const a = punto(z), b = punto({ x: z.x + z.w, y: z.y + z.h })
      return { ...z, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
    }),
  }
}
