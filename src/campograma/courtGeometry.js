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

export function getCourtGeometry(orientation, half) {
  const [x0, y0, w0, h0] = cropRect(half)
  if (orientation === 'vertical') {
    return {
      viewBox: `${y0} ${BASE_W - x0 - w0} ${h0} ${w0}`,
      markingsTransform: `translate(0,${BASE_W}) rotate(-90)`,
      aspect: h0 / w0,
    }
  }
  return {
    viewBox: `${x0} ${y0} ${w0} ${h0}`,
    markingsTransform: null,
    aspect: w0 / h0,
  }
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
