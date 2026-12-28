// Campograma editable en PowerPoint con el diseño del club: pista, fichas y caja HERRAMIENTAS
// copiadas de «SESIONES ENTRENAMIENTO/0. MODELO/Campograma.pptx». Cada elemento es un objeto suelto.
import { aPistaClub, aUnidades, BASE_H, BASE_W, flechaVisible, LINEAS, PISTA_NOIA, seVe, vistaRect } from './courtGeometry.js'
import { BALON, FITBALL, FICHAS, FICHA_DE, PULGADA, URLS as PIEZAS } from './fichas.js'
import { balonEncima, COLORS } from './diagramModel.js'
import { aDataUrl } from './render'
import pista from './club/pista.jpg'
import noia from './assets/court-horizontal.jpg'

const URLS = { pista, noia, ...PIEZAS }
type Clave = keyof typeof URLS
export type Imagenes = Record<Clave, string>
export const cargarClub = async (): Promise<Imagenes> =>
  Object.fromEntries(await Promise.all(Object.entries(URLS).map(async ([k, u]) => [k, await aDataUrl(u)]))) as Imagenes

export const SLIDE = { name: 'CLUB', width: 10, height: 7.5 }
/** Líneas de banda y fondo de la pista del club, en pulgadas. */
const CAMPO = { x: .583, y: .493, w: 8.903, h: 6.722 }

/** Punto del editor (% del recorte visible) → diapositiva. El editor vertical se tumba a horizontal. */
export function aDiapositiva(d: { orientation: string; half: string }, x: number, y: number): [number, number] {
  return enDiapositiva(d, aUnidades(d, { x, y }))
}
/** Media pista: ocupa todo el alto de la diapositiva, sin deformar. Pulgadas por unidad del editor. */
const K_MEDIA = SLIDE.height / BASE_H
const margenMedia = (half: string) => (SLIDE.width - vistaRect(half)[2] * K_MEDIA) / 2
function enDiapositiva(d: { orientation: string; half: string }, u: { x: number; y: number }): [number, number] {
  const [X, Y] = d.orientation === 'vertical' ? [BASE_W - u.y, u.x] : [u.x, u.y]
  if (d.half === 'izquierda' || d.half === 'derecha') return [margenMedia(d.half) + (X - vistaRect(d.half)[0]) * K_MEDIA, Y * K_MEDIA]
  return [CAMPO.x + (X - LINEAS.x) / LINEAS.w * CAMPO.w, CAMPO.y + (Y - LINEAS.y) / LINEAS.h * CAMPO.h]
}

const hex = (c: string) => ((COLORS as Record<string, string>)[c] ?? COLORS.negro).slice(1).toUpperCase()

/** Polilínea (puntos en pulgadas) como forma libre editable. */
function trazo(s: any, pts: [number, number][], line: Record<string, unknown>) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys)
  s.addShape('custGeom', { x, y, w: Math.max(Math.max(...xs) - x, .001), h: Math.max(Math.max(...ys) - y, .001), points: pts.map(p => ({ x: p[0] - x, y: p[1] - y })), line })
}

/** Conducción: la misma ruta ondulada. */
export function ondular(pts: [number, number][], paso = .05, amp = .055, onda = .3): [number, number][] {
  const out: [number, number][] = [pts[0]]
  let recorrido = 0
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay)
    if (!L) continue
    for (let t = paso; t < L - paso; t += paso) {
      const o = Math.sin((recorrido + t) / onda * 2 * Math.PI) * amp
      out.push([ax + (bx - ax) * t / L - (by - ay) / L * o, ay + (by - ay) * t / L + (bx - ax) / L * o])
    }
    out.push([bx, by]); recorrido += L
  }
  return out
}

/** La caja HERRAMIENTAS, fuera de la diapositiva y en las mismas posiciones que el modelo. */
function herramientas(s: any, im: Imagenes) {
  s.addText('HERRAMIENTAS', { shape: 'rect', x: 10.261, y: 2.755, w: 2.066, h: 2.101, valign: 'top', align: 'center', fontFace: 'Times New Roman', fontSize: 16, bold: true, color: '000000', fill: { color: 'FFFFFF' }, line: { color: '009670', width: 4 } })
  s.addShape('rect', { x: 10.308, y: 2.802, w: 1.972, h: 2.007, fill: { type: 'none' }, line: { color: '009670', width: 1 } })
  const img = (k: Clave, x: number, y: number, w: number, h: number, rotate = 0) => s.addImage({ data: im[k], x, y, w, h, rotate })
  img('rojo', 11.985, 3.099, .222, .333); img('amarillo', 11.51, 3.408, .217, .342, 93); img('verde', 11.429, 3.151, .318, .288, 291)
  img('balon', 11.228, 3.517, .146, .142); img('balon', 11.25, 3.75, .146, .142)
  img('cono', 11.764, 4.062, .13, .158); img('cono', 11.729, 3.825, .13, .158)
  img('porteria', 10.753, 3.306, .394, .889, 180); img('porteria', 10.286, 3.309, .394, .891)
  const flecha = (x: number, y: number, h: number, color: string, width: number, extra: Record<string, unknown> = {}) =>
    s.addShape('line', { x, y, w: 0, h, line: { color, width, endArrowType: 'arrow', ...extra } })
  flecha(11.3, 4.267, .411, 'C00000', 1.5); flecha(11.782, 4.298, .41, 'C00000', 1.5, { dashType: 'dash' })
  flecha(11.621, 4.019, .41, '009670', 1.5); flecha(11.459, 4.019, .41, '009670', 1.5, { dashType: 'dash' })
  const sube = (x: number, y: number, h: number, width: number, extra: Record<string, unknown> = {}) =>
    s.addShape('line', { x, y, w: 0, h, flipV: true, line: { color: '000000', width, endArrowType: 'arrow', ...extra } })
  sube(11.33, 5.08, .86, .75, { dashType: 'dash' }); sube(10.94, 5.08, 1.17, 2.25); sube(11.72, 5.16, 1.17, .75)
  s.addShape('line', { x: 10.62, y: 5.15, w: 0, h: .47, line: { color: '000000', width: .75 } })
}

/** Una diapositiva: pista del club con el esquema suelto; si la tarea solo tiene imagen, la imagen; si no, pista vacía. */
export function diapoClub(p: any, im: Imagenes, t: { titulo: string; diagrama?: any; imagen?: { url: string; w: number; h: number } }) {
  const s = p.addSlide(), d = aPistaClub(t.diagrama) as any
  if (!d && t.imagen) {
    const k = Math.min(10 / t.imagen.w, 7.5 / t.imagen.h), w = t.imagen.w * k, h = t.imagen.h * k
    s.addImage({ data: t.imagen.url, x: (10 - w) / 2, y: (7.5 - h) / 2, w, h })
  } else if (d && d.half !== 'completa') {
    const noia = d.fondo === 'noia', r = noia ? PISTA_NOIA : { x: 0, y: 0, w: BASE_W, h: BASE_H }, [vx, , vw] = vistaRect(d.half)
    const x0 = Math.max(vx, r.x), y0 = Math.max(0, r.y), w = (Math.min(vx + vw, r.x + r.w) - x0) * K_MEDIA, h = (Math.min(BASE_H, r.y + r.h) - y0) * K_MEDIA
    s.background = { color: noia ? PISTA_NOIA.borde.slice(1) : '005596' }
    s.addImage({ data: noia ? im.noia : im.pista, x: margenMedia(d.half) + (x0 - vx) * K_MEDIA, y: y0 * K_MEDIA, w: r.w * K_MEDIA, h: r.h * K_MEDIA, sizing: { type: 'crop', x: (x0 - r.x) * K_MEDIA, y: (y0 - r.y) * K_MEDIA, w, h } })
  } else if (d?.fondo === 'noia') {
    const k = CAMPO.w / LINEAS.w, q = CAMPO.h / LINEAS.h
    s.background = { color: PISTA_NOIA.borde.slice(1) }
    s.addImage({ data: im.noia, x: CAMPO.x + (PISTA_NOIA.x - LINEAS.x) * k, y: CAMPO.y + (PISTA_NOIA.y - LINEAS.y) * q, w: PISTA_NOIA.w * k, h: PISTA_NOIA.h * q })
  } else s.background = { data: im.pista }
  s.addNotes(t.titulo)
  herramientas(s, im)
  if (!d) return
  // Piezas reconocidas en una foto: la original queda a la izquierda, fuera de la diapositiva, para comprobarlas.
  if (d.detectado && t.imagen) s.addImage({ data: t.imagen.url, x: -4.4, y: .5, w: 4, h: 4 * t.imagen.h / t.imagen.w })

  for (const z of d.zones ?? []) {
    const [ax, ay] = aDiapositiva(d, z.x, z.y), [bx, by] = aDiapositiva(d, z.x + z.w, z.y + z.h)
    if (!seVe(d, { x: z.x + z.w / 2, y: z.y + z.h / 2 })) continue
    s.addText(z.label || '', { shape: 'rect', x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay), align: 'center', fontSize: 12, bold: true, color: '000000', fill: { color: hex(z.color), transparency: Math.round(100 - (z.opacity ?? .25) * 100) }, line: { color: hex(z.color), width: 1 } })
  }
  for (const a of d.arrows ?? []) {
    if (!a.points.some((q: any) => seVe(d, q))) continue
    let pts: [number, number][] = flechaVisible(d, a).map((u: any) => enDiapositiva(d, u))
    if (a.kind === 'conduccion') pts = ondular(pts)
    trazo(s, pts, { color: hex(a.color), width: a.kind === 'tiro' ? 2.25 : 1, dashType: a.kind === 'pase' ? 'dash' : 'solid', endArrowType: 'arrow' })
  }
  const giroBase = d.orientation === 'vertical' ? 90 : 0, F = d.half === 'completa' ? 1 : K_MEDIA * PULGADA // en media pista, las piezas crecen con ella
  for (const e of balonEncima(d.elements ?? [])) {
    if (!seVe(d, e)) continue
    const [cx, cy] = aDiapositiva(d, e.x, e.y), giro = (e.rotation || 0) + giroBase
    const pon = (k: Clave, w: number, h: number, ang = 0) => s.addImage({ data: im[k], x: cx - w * F / 2, y: cy - h * F / 2, w: w * F, h: h * F, rotate: ((Math.round(ang) % 360) + 360) % 360 })
    const forma = (shape: string, w: number, h: number, extra: Record<string, unknown>) => s.addShape(shape, { x: cx - w * F / 2, y: cy - h * F / 2, w: w * F, h: h * F, ...extra })
    const texto = (v: string, w: number, color: string, size: number) => s.addText(v, { x: cx - w / 2, y: cy - .15, w, h: .3, align: 'center', margin: 0, fontSize: size, bold: true, color })
    if (e.type === 'jugador' || e.type === 'portero') {
      const f = ((FICHA_DE as Record<string, string>)[e.color] ?? 'rojo') as keyof typeof FICHAS, [w, h, mira] = FICHAS[f]
      pon(f, w, h, giro - mira)
      if (e.label) texto(e.label, .4, f === 'amarillo' ? '000000' : 'FFFFFF', 8)
    } else if (e.type === 'balon') pon('balon', BALON, BALON)
    else if (e.type === 'fitball') {
      const aro = { transparency: 55, color: '1C1418', width: .75 }
      forma('ellipse', FITBALL, FITBALL, { fill: { color: hex(e.color) }, line: { color: '1C1418', width: 1 } })
      for (const k of [.62, .22]) forma('ellipse', FITBALL, FITBALL * k, { line: aro })
      s.addShape('ellipse', { x: cx - FITBALL * .315 * F, y: cy - FITBALL * .335 * F, w: FITBALL * .28 * F, h: FITBALL * .17 * F, fill: { color: 'FFFFFF', transparency: 15 } })
    }
    else if (e.type === 'cono') pon('cono', .13, .158)
    else if (e.type === 'conoPlano') pon('cono', .1, .12)
    else if (e.type === 'porteriaGrande') pon('porteria', .394, .889, giro)
    else if (e.type === 'porteria') pon('porteria', .24, .54, giro)
    else if (e.type === 'texto') texto(e.label, 2, hex(e.color), 14)
    else if (e.type === 'valla') forma('rect', .45, .07, { rotate: giro % 360, fill: { color: hex(e.color) } })
    else if (e.type === 'maniqui') forma('ellipse', .2, .34, { rotate: giro % 360, fill: { color: hex(e.color) }, line: { color: '000000', width: 1 } })
    else for (let i = -3; i <= 3; i++) { // escalera: peldaños sueltos
      const r = giro * Math.PI / 180
      s.addShape('rect', { x: cx + (Math.cos(r) * i * .14 - .02) * F, y: cy + (Math.sin(r) * i * .14 - .17) * F, w: .04 * F, h: .34 * F, rotate: giro % 360, fill: { color: hex(e.color) } })
    }
  }
}
