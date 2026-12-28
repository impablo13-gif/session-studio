// Modelo de datos de un campograma: catálogo de elementos, fábricas y utilidades.
// Todas las posiciones son porcentuales (0-100) sobre el área de juego visible,
// para que el dibujo sea independiente del tamaño de pantalla.

import { aPorcentaje, aUnidades, porteriasPista } from './courtGeometry.js'

export function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// Paleta de identidad del club: rojos vivos + blancos, con el azul como
// único color de resalte (comodines, porteros, pases).
export const COLORS = {
  rojo: '#e3241a',
  granate: '#8c1424',
  blanco: '#ffffff',
  gris: '#d8d2cc',
  azul: '#1f6fe0',
  negro: '#201418',
  naranja: '#ff9900',
  amarillo: '#ffe600',
  verde: '#00a84f',
}

export const COLOR_OPTIONS = Object.keys(COLORS)
// Las que se ofrecen: las seis fichas del club.
export const SWATCHES = ['rojo', 'naranja', 'azul', 'negro', 'amarillo', 'verde']

// Tipos de marcador (jugadores, material). "team" solo aplica a jugador/portero.
export const MARKER_TYPES = [
  { id: 'jugador', label: 'Jugador', defaultColor: 'naranja', hasLabel: true },
  { id: 'portero', label: 'Portero', defaultColor: 'negro', hasLabel: true },
  { id: 'cono', label: 'Cono alto', defaultColor: 'rojo', hasLabel: false },
  { id: 'conoPlano', label: 'Cono plano / pica', defaultColor: 'granate', hasLabel: false },
  { id: 'balon', label: 'Balón', defaultColor: 'blanco', hasLabel: false },
  { id: 'valla', label: 'Valla / obstáculo', defaultColor: 'azul', hasLabel: false },
  { id: 'escalera', label: 'Escalera de coordinación', defaultColor: 'rojo', hasLabel: false },
  { id: 'maniqui', label: 'Maniquí', defaultColor: 'blanco', hasLabel: false },
  { id: 'porteria', label: 'Portería pequeña / minigoal', defaultColor: 'azul', hasLabel: false },
  { id: 'porteriaGrande', label: 'Portería reglamentaria', defaultColor: 'negro', hasLabel: false },
  { id: 'texto', label: 'Texto libre', defaultColor: 'negro', hasLabel: true },
]

export const MARKER_TYPE_IDS = MARKER_TYPES.map((m) => m.id)

export function markerMeta(type) {
  return MARKER_TYPES.find((m) => m.id === type) || MARKER_TYPES[0]
}

// Tipos de flecha: convención habitual en pizarras tácticas.
export const ARROW_TYPES = [
  { id: 'movimiento', label: 'Movimiento (sin balón)', dash: null, wavy: false, defaultColor: 'negro', width: 1.7 },
  { id: 'pase', label: 'Pase', dash: '6 4', wavy: false, defaultColor: 'azul', width: 1.7 },
  { id: 'conduccion', label: 'Conducción / regate', dash: null, wavy: true, defaultColor: 'granate', width: 1.7 },
  { id: 'tiro', label: 'Tiro / remate', dash: null, wavy: false, defaultColor: 'rojo', width: 2.6 },
]

export function arrowMeta(kind) {
  return ARROW_TYPES.find((a) => a.id === kind) || ARROW_TYPES[0]
}

export function createElement(type, x, y) {
  const meta = markerMeta(type)
  return {
    id: uid(),
    type,
    x,
    y,
    color: meta.defaultColor,
    label: type === 'texto' ? 'Texto' : '',
    rotation: 0,
  }
}

export function createArrow(kind, points) {
  const meta = arrowMeta(kind)
  return {
    id: uid(),
    kind,
    color: meta.defaultColor,
    points,
  }
}

export function createZone(x, y, w, h) {
  return {
    id: uid(),
    x,
    y,
    w,
    h,
    color: 'rojo',
    opacity: 0.22,
    label: '',
  }
}

export function emptyDiagram() {
  return {
    id: uid(),
    title: '',
    duration: '',
    objective: '',
    description: '',
    teams: '',
    orientation: 'horizontal', // 'horizontal' | 'vertical'
    half: 'completa', // 'completa' | 'izquierda' | 'derecha'
    pista: 'club', // sin esta marca: dibujado sobre la pista antigua (aPistaClub)
    elements: [],
    arrows: [],
    zones: [],
    createdAt: null,
  }
}

function clampPct(n) {
  const v = Number(n)
  if (Number.isNaN(v)) return 50
  return Math.max(0, Math.min(100, v))
}

/** Jugadores en naranja y azul, como en las sesiones del club. Convierte los dibujos hechos con la paleta anterior
 *  (propio rojo/granate, rival blanco/gris, comodín azul) sin juntar nunca dos equipos en un color. */
export function aColoresClub(d) {
  const esJugador = (e) => e.type === 'jugador' || e.type === 'portero'
  const hay = new Set(d.elements.filter(esJugador).map((e) => e.color))
  const nuevo = {}
  const pasar = (de, ...a) => {
    if (!hay.has(de)) return
    const libre = a.find((c) => !Object.values(nuevo).includes(c) && (!hay.has(c) || nuevo[c]))
    if (libre) nuevo[de] = libre
  }
  if (hay.has('blanco') || hay.has('gris')) pasar('azul', 'amarillo', 'verde')
  pasar('rojo', 'naranja')
  pasar('granate', 'naranja', 'rojo')
  pasar('blanco', 'azul', 'amarillo')
  pasar('gris', 'azul', 'verde')
  return Object.keys(nuevo).length ? { ...d, elements: d.elements.map((e) => (esJugador(e) && nuevo[e.color] ? { ...e, color: nuevo[e.color] } : e)) } : d
}

/** Los balones al final, para que ninguna ficha los tape. */
export const balonEncima = (elements) => [...elements.filter((e) => e.type !== 'balon'), ...elements.filter((e) => e.type === 'balon')]

const esFicha = (e) => e.type === 'jugador' || e.type === 'portero'
// Unidades de pista por cada 1 %: la completa mide 400 x 200.
const unidades = (d) => {
  const largo = d.half === 'completa' ? 4 : 2
  return d.orientation === 'vertical' ? [2, largo] : [largo, 2]
}
const haciaDondeMira = (e) => {
  const r = ((e.rotation || 0) * Math.PI) / 180
  return [Math.sin(r), -Math.cos(r)]
}

/** Sitio para el balón pegado a `de` en la dirección (dx, dy); si ahí hay otra ficha o se sale, gira hasta encontrar hueco. */
function sitioBalon(d, de, dx, dy) {
  const [ux, uy] = unidades(d), sep = 11, base = Math.atan2(dy, dx)
  const sitios = [0, 45, -45, 90, -90, 135, -135, 180].map((g) => {
    const a = base + (g * Math.PI) / 180
    return { x: de.x + (Math.cos(a) * sep) / ux, y: de.y + (Math.sin(a) * sep) / uy }
  })
  const libre = (p) => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100 && !d.elements.some((e) => esFicha(e) && Math.hypot((e.x - p.x) * ux, (e.y - p.y) * uy) < 10)
  const p = sitios.find(libre) || sitios[0]
  return { x: clampPct(p.x), y: clampPct(p.y) }
}

/** Saca al lado los balones que la IA dibuja encima de una ficha: hacia su pase, conducción o tiro o, si no hay, hacia donde mira. */
function separarBalones(d) {
  const [ux, uy] = unidades(d), dist = (a, b) => Math.hypot((a.x - b.x) * ux, (a.y - b.y) * uy)
  return { ...d, elements: d.elements.map((b) => {
    const ficha = b.type === 'balon' && d.elements.find((e) => esFicha(e) && dist(e, b) < 8)
    if (!ficha) return b
    const flecha = d.arrows.find((a) => a.kind !== 'movimiento' && dist(a.points[0], ficha) < 15)
    const [dx, dy] = flecha ? [(flecha.points[1].x - ficha.x) * ux, (flecha.points[1].y - ficha.y) * uy] : haciaDondeMira(ficha)
    return { ...b, ...sitioBalon(d, ficha, dx, dy) }
  }) }
}

// ---------- colocación de los dibujos de la IA ----------
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const cercano = (p, lista) => lista.reduce((m, q) => (!m || distancia(p, q) < distancia(p, m) ? q : m), null)
const centro = (ps) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length })
const esPorteria = (e) => e.type === 'porteria' || e.type === 'porteriaGrande'
/** Giro para mirar de `de` a `a` (unidades): las fichas miran arriba con 0; las porterías se abren a la derecha, de 90 en 90. */
const giroFicha = (de, a) => Math.round((Math.atan2(a.x - de.x, de.y - a.y) * 180) / Math.PI)
const giroPorteria = (de, a) => Math.round(Math.atan2(a.y - de.y, a.x - de.x) / (Math.PI / 2)) * 90

/** Los elementos con las fichas (las que pasen `cuales`) mirando al balón que tienen más cerca. */
export function mirarAlBalon(d, cuales = () => true) {
  const balones = d.elements.filter((e) => e.type === 'balon').map((e) => aUnidades(d, e))
  if (!balones.length) return d.elements
  return d.elements.map((e) => {
    if (!esFicha(e) || !cuales(e)) return e
    const u = aUnidades(d, e)
    return { ...e, rotation: giroFicha(u, cercano(u, balones)) }
  })
}
/** Giro con el que entra una pieza puesta a mano: la ficha mira al balón (o al centro) y la portería se abre al centro. */
export function orientarNuevo(d, el) {
  if (!esFicha(el) && !esPorteria(el)) return 0
  const u = aUnidades(d, el), medio = aUnidades(d, { x: 50, y: 50 })
  if (esPorteria(el)) return giroPorteria(u, medio)
  return giroFicha(u, cercano(u, d.elements.filter((e) => e.type === 'balon').map((e) => aUnidades(d, e))) || medio)
}

/** Quita las porterías grandes que repiten la pintada en la pista y abre las demás hacia los jugadores. */
function colocarPorterias(d) {
  const pista = porteriasPista(d), fichas = d.elements.filter((e) => e.type === 'jugador').map((e) => aUnidades(d, e))
  return { ...d, elements: d.elements
    .filter((e) => e.type !== 'porteriaGrande' || !pista.some((m) => distancia(aUnidades(d, e), m) < 45))
    .map((e) => (esPorteria(e) && fichas.length ? { ...e, rotation: giroPorteria(aUnidades(d, e), centro(fichas)) } : e)) }
}

/** Un balón suelto y lejos de todos va a los pies de quien empieza la jugada o, si no hay flecha, del más cercano. */
function acercarBalon(d) {
  const balones = d.elements.filter((e) => e.type === 'balon'), fichas = d.elements.filter(esFicha)
  if (balones.length !== 1 || !fichas.length) return d
  const b = aUnidades(d, balones[0]), u = (e) => aUnidades(d, e), masCerca = (p) => fichas.reduce((m, e) => (distancia(u(e), p) < distancia(u(m), p) ? e : m))
  if (distancia(u(masCerca(b)), b) < 25) return d
  const flecha = d.arrows.find((a) => a.kind !== 'movimiento'), dueno = masCerca(flecha ? u(flecha.points[0]) : b)
  return { ...d, elements: d.elements.map((e) => (e === balones[0] ? { ...e, x: dueno.x, y: dueno.y } : e)) } // separarBalones lo saca al lado
}

/** Cada portería se queda con su portero más cercano: delante de la línea y entre el centro de la portería y el balón. */
function colocarPorteros(d) {
  const porteros = d.elements.filter((e) => e.type === 'portero'), sitio = new Map(), colores = new Set(d.elements.filter((e) => e.type === 'jugador').map((e) => e.color))
  const moviles = d.elements.filter(esPorteria).map((e) => {
    const r = ((e.rotation || 0) * Math.PI) / 180, u = aUnidades(d, e), fondo = e.type === 'porteria' ? 5 : 8
    return { x: u.x + Math.cos(r) * fondo, y: u.y + Math.sin(r) * fondo, dx: Math.cos(r), dy: Math.sin(r) }
  })
  const balones = d.elements.filter((e) => e.type === 'balon').map((e) => aUnidades(d, e))
  for (const m of [...moviles, ...porteriasPista(d)]) {
    const p = porteros.filter((e) => !sitio.has(e)).sort((a, b) => distancia(aUnidades(d, a), m) - distancia(aUnidades(d, b), m))[0]
    if (!p || distancia(aUnidades(d, p), m) > 50) continue // lejos de la portería: portero-jugador o esperando
    const suyo = aUnidades(d, p), b = cercano(m, balones)
    let [vx, vy] = [m.dx, m.dy]
    // Si el balón es suyo o está detrás de la línea, sale recto.
    if (b && distancia(b, suyo) > 20 && (b.x - m.x) * m.dx + (b.y - m.y) * m.dy > 12) { const l = distancia(b, m); vx = (b.x - m.x) / l; vy = (b.y - m.y) / l }
    sitio.set(p, { ...aPorcentaje(d, { x: m.x + vx * 13, y: m.y + vy * 13 }), antes: suyo })
  }
  const color = colores.has('negro') ? 'amarillo' : 'negro'
  return { ...d, elements: d.elements.map((e) => {
    if (e.type === 'portero') { const s = sitio.get(e); return { ...e, color: colores.has(e.color) ? color : e.color, ...(s && { x: s.x, y: s.y }) } }
    // el balón que tenía el portero va con él
    const u = e.type === 'balon' && aUnidades(d, e), s = u && [...sitio.values()].find((q) => distancia(q.antes, u) < 20)
    if (!s) return e
    const n = aUnidades(d, s)
    return { ...e, ...aPorcentaje(d, { x: u.x + n.x - s.antes.x, y: u.y + n.y - s.antes.y }) }
  }) }
}

/** Repasa un dibujo de la IA: porterías, balón, porteros y hacia dónde mira cada uno. */
function colocarDibujo(d, nombre) {
  const n = colocarPorteros(conBalon(separarBalones(acercarBalon(colocarPorterias(d))), nombre))
  return { ...n, elements: mirarAlBalon(n) }
}

/** Pone un balón si el dibujo tiene jugadores y no trae ninguno: donde empieza el primer pase, conducción o tiro o,
 *  si no hay, delante del jugador de campo más centrado. No lo pone en tareas que por su nombre no lo llevan. */
export function conBalon(d, nombre = '') {
  const jugadores = d.elements.filter((e) => e.type === 'jugador')
  if (!jugadores.length || d.elements.some((e) => e.type === 'balon') || /calma|estiramiento|movilidad|gimnasio|fuerza|sin bal[oó]n/i.test(nombre)) return d
  const [ux, uy] = unidades(d)
  const flecha = (d.arrows || []).find((a) => a.kind !== 'movimiento' && a.points?.length > 1)
  let de, dx, dy
  if (flecha) {
    const [a, b] = flecha.points
    de = a; dx = (b.x - a.x) * ux; dy = (b.y - a.y) * uy
  } else {
    const lejos = (e) => Math.hypot((e.x - 50) * ux, (e.y - 50) * uy)
    de = jugadores.reduce((m, e) => (lejos(e) < lejos(m) ? e : m))
    ;[dx, dy] = haciaDondeMira(de)
  }
  const p = sitioBalon(d, de, dx, dy)
  return { ...d, elements: [...d.elements, createElement('balon', p.x, p.y)] }
}

/** Flechas que se dejan en un dibujo de la IA: el campograma tiene que entenderse de un vistazo. */
const MAX_FLECHAS = 3

// Convierte el JSON crudo devuelto por la IA (sin ids, con datos potencialmente
// incompletos) en un objeto de campograma válido para el editor.
export function sanitizeDiagramResult(raw, nombre) {
  const d = emptyDiagram()
  if (!raw || typeof raw !== 'object') return d

  d.title = typeof raw.title === 'string' ? raw.title : ''
  d.duration = typeof raw.duration === 'string' ? raw.duration : ''
  d.objective = typeof raw.objective === 'string' ? raw.objective : ''
  d.description = typeof raw.description === 'string' ? raw.description : ''
  d.teams = typeof raw.teams === 'string' ? raw.teams : ''
  d.orientation = raw.orientation === 'vertical' ? 'vertical' : 'horizontal'
  d.half = ['izquierda', 'derecha'].includes(raw.half) ? raw.half : 'completa'

  d.elements = Array.isArray(raw.elements)
    ? raw.elements
        .filter((e) => e && MARKER_TYPE_IDS.includes(e.type))
        .map((e) => ({
          id: uid(),
          type: e.type,
          x: clampPct(e.x),
          y: clampPct(e.y),
          color: COLOR_OPTIONS.includes(e.color) ? e.color : markerMeta(e.type).defaultColor,
          label: e.type === 'texto' && typeof e.label === 'string' ? e.label.slice(0, 24) : '', // las fichas, sin números
          rotation: Number.isFinite(Number(e.rotation)) ? Number(e.rotation) : 0,
        }))
    : []

  d.arrows = Array.isArray(raw.arrows)
    ? raw.arrows
        .filter((a) => a && ARROW_TYPES.some((t) => t.id === a.kind) && Array.isArray(a.points) && a.points.length >= 2)
        .slice(0, MAX_FLECHAS)
        .map((a) => ({
          id: uid(),
          kind: a.kind,
          color: COLOR_OPTIONS.includes(a.color) ? a.color : arrowMeta(a.kind).defaultColor,
          points: a.points.map((p) => ({ x: clampPct(p.x), y: clampPct(p.y) })),
        }))
    : []

  d.zones = Array.isArray(raw.zones)
    ? raw.zones
        .filter((z) => z && Number.isFinite(Number(z.w)) && Number.isFinite(Number(z.h)))
        .map((z) => ({
          id: uid(),
          x: clampPct(z.x),
          y: clampPct(z.y),
          w: Math.max(3, Math.min(100, Number(z.w))),
          h: Math.max(3, Math.min(100, Number(z.h))),
          color: COLOR_OPTIONS.includes(z.color) ? z.color : 'rojo',
          opacity: 0.22,
          label: typeof z.label === 'string' ? z.label.slice(0, 40) : '',
        }))
    : []

  return colocarDibujo(d, nombre || d.title)
}

// Descripción del esquema JSON que debe devolver el modelo de IA, en español,
// pensada para pegarse justo detrás del prompt del sistema.
export const DIAGRAM_JSON_SCHEMA_DESCRIPTION = `
Debes responder ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después, sin explicaciones, sin bloques de markdown), con esta forma exacta:

{
  "title": "string corto, el nombre de la tarea",
  "duration": "string corto, p.ej. '8'' o '10-12''",
  "objective": "string corto con el objetivo principal de la tarea",
  "description": "string con la descripción/variantes tal como se explicaría en una ficha de sesión",
  "teams": "string corto describiendo los equipos/grupos (p.ej. '2 equipos de 4 + comodín')",
  "orientation": "horizontal" | "vertical",
  "half": "completa" | "izquierda" | "derecha",
  "elements": [
    {
      "type": "jugador" | "portero" | "cono" | "conoPlano" | "balon" | "valla" | "escalera" | "maniqui" | "porteria" | "porteriaGrande" | "texto",
      "x": number (0-100, posición horizontal porcentual sobre el espacio de trabajo visible),
      "y": number (0-100, posición vertical porcentual sobre el espacio de trabajo visible),
      "color": "naranja" | "azul" | "amarillo" | "negro" | "verde" | "rojo",
      "label": "string corto opcional (solo si type es 'texto'; los jugadores van sin números ni iniciales)",
      "rotation": number opcional en grados (0 = mirando hacia arriba), por defecto 0
    }
  ],
  "arrows": [
    {
      "kind": "movimiento" | "pase" | "conduccion" | "tiro",
      "color": "naranja" | "azul" | "amarillo" | "negro" | "verde" | "rojo" (opcional, si no se indica se usa el color por defecto del tipo),
      "points": [ { "x": number (0-100), "y": number (0-100) }, ... al menos 2 puntos ]
    }
  ],
  "zones": [
    {
      "x": number (0-100, esquina superior-izquierda),
      "y": number (0-100, esquina superior-izquierda),
      "w": number (ancho en % del espacio de trabajo),
      "h": number (alto en % del espacio de trabajo),
      "color": "naranja" | "azul" | "amarillo" | "negro" | "verde" | "rojo",
      "label": "string corto opcional"
    }
  ]
}

Reglas importantes:
- "half" indica si la tarea usa la pista completa o solo un medio campo (útil en tareas de espacio reducido); si usas "izquierda" o "derecha", coloca los elementos dentro del rango 0-100 igualmente (el editor ya recorta la vista a ese medio campo, tú sigues describiendo posiciones relativas al espacio de trabajo visible).
- Si la tarea es de espacio reducido dentro de la pista completa (p.ej. un rondo en una zona concreta), dibuja además una "zone" semitransparente delimitando ese espacio y coloca los jugadores dentro.
- Reparte los elementos de forma realista y sin solapamientos, como se dibujaría a mano en una pizarra táctica: como en las sesiones del club, el equipo propio en "naranja" y el rival/segundo equipo en "azul", salvo que el texto de la tarea indique otra cosa. Usa "amarillo" para comodines, "negro" para porteros y "verde" solo si hay un tercer equipo.
- Dibuja SIEMPRE el balón ("balon") junto al jugador que lo tiene al empezar, y varios si la tarea usa varios (uno por rondo o por fila). Solo se omite en tareas físicas o de estiramientos sin balón.
- Usa "porteria" para minigoles (tareas de espacio reducido, finalizaciones múltiples) y "porteriaGrande" solo para una portería reglamentaria portátil colocada dentro de la pista. Si la tarea usa varias porterías pequeñas a la vez, dibújalas todas.
- Dibujo limpio: como máximo ${MAX_FLECHAS} flechas, solo las que explican la idea principal y la más importante primero; si la tarea se entiende sin flechas, ninguna. Sin números en los jugadores y sin textos salvo que sean imprescindibles.
- La pista ya trae pintadas sus dos porterías reglamentarias: NO las añadas. Están en el centro de cada fondo. Con "horizontal": izquierda (x 5, y 50) y derecha (x 95, y 50). Con "vertical": arriba (x 50, y 5) y abajo (x 50, y 95). En media pista solo se ve una: "izquierda" horizontal, la de x 10; "derecha" horizontal, la de x 90; "derecha" vertical, la de arriba (y 10); "izquierda" vertical, la de abajo (y 90). Orienta el ataque hacia ella.
- Si la tarea se juega en medio campo o menos con una sola portería reglamentaria, usa media pista: se ve más grande.
- Cada "portero" va delante de su portería, nunca dentro de la red ni en el centro del campo, salvo que actúe como portero-jugador.
- Usa "pase" para líneas discontinuas de pase de balón, "movimiento" para desplazamientos de jugador sin balón, "conduccion" para conducción/regate con balón, y "tiro" para el remate a portería.
- No inventes datos que no se puedan deducir; si la duración o los equipos no aparecen en el texto, deja esos campos como string vacío "".
- Nunca devuelvas nada fuera del objeto JSON.
`.trim()
