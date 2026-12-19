// Sistema de coordenadas del campograma.
// El campo completo se modela siempre en un espacio base de 400x200 (10 px por metro,
// pista reglamentaria de fútbol sala 40x20m). "half" recorta ese espacio y "orientation"
// gira la pista 90º para presentaciones en vertical. Los elementos del dibujo siempre
// guardan su posición como % (0-100) del recorte visible, para que el cálculo de clics
// del ratón sea siempre un simple porcentaje sobre el rectángulo del SVG en pantalla.

export const BASE_W = 400
export const BASE_H = 200

function cropRect(half) {
  if (half === 'izquierda') return [0, 0, 200, 200]
  if (half === 'derecha') return [200, 0, 200, 200]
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
