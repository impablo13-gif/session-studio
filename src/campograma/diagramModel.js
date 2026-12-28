// Modelo de datos de un campograma: catálogo de elementos, fábricas y utilidades.
// Todas las posiciones son porcentuales (0-100) sobre el área de juego visible,
// para que el dibujo sea independiente del tamaño de pantalla.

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
  { id: 'movimiento', label: 'Movimiento (sin balón)', dash: null, wavy: false, defaultColor: 'negro', width: 2.2 },
  { id: 'pase', label: 'Pase', dash: '6 4', wavy: false, defaultColor: 'azul', width: 2.2 },
  { id: 'conduccion', label: 'Conducción / regate', dash: null, wavy: true, defaultColor: 'granate', width: 2.2 },
  { id: 'tiro', label: 'Tiro / remate', dash: null, wavy: false, defaultColor: 'rojo', width: 3.4 },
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

/** Pone un balón si el dibujo tiene jugadores y no trae ninguno: donde empieza el primer pase, conducción o tiro o,
 *  si no hay, delante del jugador de campo más centrado. No lo pone en tareas que por su nombre no lo llevan. */
export function conBalon(d, nombre = '') {
  const jugadores = d.elements.filter((e) => e.type === 'jugador')
  if (!jugadores.length || d.elements.some((e) => e.type === 'balon') || /calma|estiramiento|movilidad|gimnasio|fuerza|sin bal[oó]n/i.test(nombre)) return d
  // Unidades de pista por cada 1 %: la completa mide 400 x 200.
  const largo = d.half === 'completa' ? 4 : 2, [ux, uy] = d.orientation === 'vertical' ? [2, largo] : [largo, 2]
  const flecha = (d.arrows || []).find((a) => a.kind !== 'movimiento' && a.points?.length > 1)
  let de, dx, dy
  if (flecha) {
    const [a, b] = flecha.points
    de = a; dx = (b.x - a.x) * ux; dy = (b.y - a.y) * uy
  } else {
    const lejos = (e) => Math.hypot((e.x - 50) * ux, (e.y - 50) * uy)
    de = jugadores.reduce((m, e) => (lejos(e) < lejos(m) ? e : m))
    const r = ((de.rotation || 0) * Math.PI) / 180
    dx = Math.sin(r); dy = -Math.cos(r)
  }
  const n = Math.hypot(dx, dy) || 1, sep = 11 // justo delante de la ficha
  return { ...d, elements: [...d.elements, createElement('balon', clampPct(de.x + (dx / n) * sep / ux), clampPct(de.y + (dy / n) * sep / uy))] }
}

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
          label: typeof e.label === 'string' ? e.label.slice(0, 24) : '',
          rotation: Number.isFinite(Number(e.rotation)) ? Number(e.rotation) : 0,
        }))
    : []

  d.arrows = Array.isArray(raw.arrows)
    ? raw.arrows
        .filter((a) => a && ARROW_TYPES.some((t) => t.id === a.kind) && Array.isArray(a.points) && a.points.length >= 2)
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

  return conBalon(d, nombre || d.title)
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
      "label": "string corto opcional (número o inicial del jugador, o el texto si type es 'texto')",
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
- Usa "porteria" para minigoles (tareas de espacio reducido, finalizaciones múltiples) y "porteriaGrande" para una portería reglamentaria completa (finalización real, portero incluido). Si la tarea usa varias porterías pequeñas a la vez, dibújalas todas.
- Usa "pase" para líneas discontinuas de pase de balón, "movimiento" para desplazamientos de jugador sin balón, "conduccion" para conducción/regate con balón, y "tiro" para el remate a portería.
- No inventes datos que no se puedan deducir; si la duración o los equipos no aparecen en el texto, deja esos campos como string vacío "".
- Nunca devuelvas nada fuera del objeto JSON.
`.trim()
