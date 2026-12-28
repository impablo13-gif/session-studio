import { describe, expect, it } from 'vitest'
import { nuevaSesion, nuevaTarea, tareaEnSesion, validarCopia, type Sesion } from '../src/db'
import { copiarSesion } from '../src/copias'
import { archivosTareas, conCalma, docDeSesion, nombreClub } from '../src/exportar'
import { aUnidades, cambiarEspacio, porteriasPista, seVe } from '../src/campograma/courtGeometry.js'
import { aColoresClub, balonEncima, rotulosPedidos, conBalon, sanitizeDiagramResult } from '../src/campograma/diagramModel.js'
import { carga, cargaPorSemana, historialAsistencia } from '../src/evolucion'
import { planJuntar } from '../src/juntar'
import { enlaceVideo, textoSesion } from '../src/plan'
import { pasos } from '../src/pista'
import { aplicarRecorte, minutosPausas, proponerRecorte } from '../src/recorte'
import { buscar, sinFiltros } from '../src/search'
import { faseSerie, minSeries, segSeries, textoSeries } from '../src/series'
import { anadirPosicion, cambiarEnPosicion, enInstante, enPosicion, quitarPosicion } from '../src/campograma/movimiento'

const con = (fecha: string, mins: number[], extra: Partial<Sesion> = {}): Sesion => { const s = { ...nuevaSesion(), fecha, ...extra }; s.bloques[1].tareas = mins.map(m => tareaEnSesion(nuevaTarea({ nombre: 'T' + m, duracionMin: m }))); return s }
const copia = (p: any) => validarCopia({ formato: 'session-studio-copia', tareas: [], sesiones: [], ...JSON.parse(JSON.stringify(p)) })
const x = { n: 4, trabajo: 3, descanso: 1 }

it('la carpeta lleva un archivo por tarea, en orden y sin pisarse aunque se llamen igual', () => {
  const s = con('2026-12-01', [10, 10]); s.bloques[0].tareas = [tareaEnSesion(nuevaTarea({ nombre: 'Rondo 4/2: ¡presión!' }))]
  const a = archivosTareas(docDeSesion(s))
  expect(a.map(x => x.nombre)).toEqual(['01-rondo-4-2-presion.pptx', '02-t10.pptx', '03-t10.pptx']); expect(a.map(x => x.doc.bloques.flatMap(b => b.tareas).length)).toEqual([1, 1, 1])
})
it('la hoja añade la vuelta a la calma solo si la sesión no la trae', () => {
  const s = con('2026-12-01', [10]), d = conCalma(docDeSesion(s))
  expect(d.bloques.map(b => b.tareas.length)).toEqual([0, 1, 1]); expect(d.bloques[2].tareas[0].nombre).toBe('Vuelta a la calma')
  expect(conCalma(d)).toBe(d); expect(conCalma({ ...d, bloques: d.bloques.slice(0, 2) }).bloques).toHaveLength(3)
})
it('la cabecera trae los valores del club y respeta los de la sesión', () => {
  const c = (x: Partial<Sesion>) => { const { numero, lugar, hora } = docDeSesion(con('2026-12-01', [], x)).sesion!; return [numero, lugar, hora] }
  expect(c({ nombre: 'Rondos 4 vs 2' })).toEqual(['XX', 'Agustín Mourís', '10:30'])
  expect(c({ nombre: 'SESION 98 - Martes', lugar: 'Fontes do Sar', horaInicio: '16:30' })).toEqual(['98', 'Fontes do Sar', '16:30'])
})
it('el archivo se llama como en las sesiones del club', () => {
  const n = (nombre: string, fecha: string, horaInicio?: string) => nombreClub(docDeSesion(con(fecha, [], { nombre, horaInicio })).sesion!)
  expect(n('Sesión 114', '2026-12-24')).toBe('114. Jueves 24M'); expect(n('115. Lunes 28T', '2026-12-28', '16:30')).toBe('115. Lunes 28T')
  expect(n('Rondos', '2026-12-05')).toBe('XX. Sábado 5M')
})
it('los jugadores pasan a naranja y azul sin juntar equipos', () => {
  const c = (...cs: string[]) => aColoresClub({ elements: cs.map(color => ({ type: 'jugador', color })) }).elements.map((e: any) => e.color)
  expect(c('rojo', 'blanco', 'azul', 'negro')).toEqual(['naranja', 'azul', 'amarillo', 'negro']); expect(c('rojo', 'azul')).toEqual(['naranja', 'azul'])
  expect(c('rojo', 'granate', 'gris')).toEqual(['naranja', 'rojo', 'azul']); expect(c('rojo', 'naranja', 'azul')).toEqual(['rojo', 'naranja', 'azul'])
  expect(aColoresClub({ elements: [{ type: 'portero', color: 'negro' }, { type: 'jugador', color: 'verde' }] }).elements.map((e: any) => e.color)).toEqual(['amarillo', 'verde'])
  const todos = ['rojo', 'granate', 'blanco', 'gris', 'azul', 'negro']; expect(new Set(c(...todos)).size).toBe(6)
})
it('pone un balón si falta, junto a quien lo juega', () => {
  const j = (x: number, y: number, rotation = 0) => ({ type: 'jugador', color: 'naranja', x, y, rotation }), base = { orientation: 'horizontal', half: 'completa', arrows: [] as any[], zones: [] }
  const bal = (d: any, n?: string) => conBalon(d, n).elements.filter((e: any) => e.type === 'balon').map((e: any) => [e.x, e.y])
  expect(bal({ ...base, elements: [j(10, 10), j(50, 40, 90)] })).toEqual([[52.75, 40]])
  expect(bal({ ...base, elements: [j(10, 10), j(50, 40)], arrows: [{ kind: 'movimiento', points: [{ x: 50, y: 40 }, { x: 60, y: 40 }] }, { kind: 'pase', points: [{ x: 10, y: 10 }, { x: 10, y: 60 }] }] })).toEqual([[10, 15.5]])
  // junto a la banda o con otra ficha delante, busca hueco sin salirse ni taparla
  const [[bx, by]] = bal({ ...base, elements: [j(50, 1)] }); expect(by).toBeGreaterThanOrEqual(0); expect(Math.hypot((bx - 50) * 4, (by - 1) * 2)).toBeCloseTo(11)
  expect(bal({ ...base, elements: [j(50, 50, 90), j(53, 50)] })[0][0]).not.toBeCloseTo(52.75)
  const ya = { ...base, elements: [j(1, 1), { type: 'balon', x: 5, y: 5 }] }; expect(conBalon(ya)).toBe(ya)
  expect(bal({ ...base, elements: [j(1, 1)] }, 'Vuelta a la calma')).toEqual([]); expect(bal({ ...base, elements: [] })).toEqual([])
})
it('saca el balón de debajo de la ficha y lo dibuja encima de todo', () => {
  const ia = (b: any, arrows: any[] = []) => sanitizeDiagramResult({ half: 'completa', arrows, elements: [b, { type: 'jugador', x: 50, y: 50, rotation: 90 }] }).elements.find((e: any) => e.type === 'balon')
  expect(ia({ type: 'balon', x: 50, y: 50 })).toMatchObject({ x: 52.75, y: 50 })
  expect(ia({ type: 'balon', x: 50, y: 50 }, [{ kind: 'pase', points: [{ x: 50, y: 50 }, { x: 20, y: 50 }] }])).toMatchObject({ x: 47.25, y: 50 })
  expect(ia({ type: 'balon', x: 55, y: 50 })).toMatchObject({ x: 55, y: 50 }); expect(ia({ type: 'balon', x: 90, y: 90 })).toMatchObject({ x: 52.75, y: 50 }) // perdido: a los pies
  expect(balonEncima([{ type: 'balon' }, { type: 'jugador' }]).map((e: any) => e.type)).toEqual(['jugador', 'balon'])
})
it('los dibujos de la IA salen limpios: sin números y con tres flechas como mucho', () => {
  const f = { kind: 'pase', points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] }
  const d = sanitizeDiagramResult({ elements: [{ type: 'jugador', x: 5, y: 5, label: '7' }, { type: 'portero', x: 50, y: 5, label: '1' }, { type: 'texto', x: 9, y: 50, label: 'Zona' }], arrows: Array(6).fill(f) })
  expect(d.elements.map((e: any) => e.label)).toEqual(['', '', 'Zona', '']); expect(d.arrows).toHaveLength(3)
})
it('la IA: portero en su portería, sin porterías repetidas y todos mirando al balón', () => {
  for (const [half, orientation, px, py] of [['izquierda', 'horizontal', 10, 50], ['derecha', 'horizontal', 90, 50], ['derecha', 'vertical', 50, 10], ['izquierda', 'vertical', 50, 90]] as const) {
    const d = sanitizeDiagramResult({ half, orientation, arrows: [], elements: [{ type: 'porteriaGrande', x: px, y: py }, { type: 'portero', x: px, y: py, color: 'azul' }, { type: 'jugador', x: 50, y: 50, color: 'azul' }, { type: 'balon', x: 54, y: 54 }] })
    const de = (t: string) => d.elements.find((e: any) => e.type === t), u = (e: any) => aUnidades(d, e), p = de('portero'), [m] = porteriasPista(d), b = u(de('balon'))
    expect(de('porteriaGrande')).toBeUndefined(); expect(p.color).toBe('verde')
    expect(Math.hypot(u(p).x - m.x, u(p).y - m.y)).toBeCloseTo(13); expect((u(p).x - m.x) * m.dx + (u(p).y - m.y) * m.dy).toBeGreaterThan(5)
    for (const e of [p, de('jugador')]) { const a = e.rotation * Math.PI / 180, l = Math.hypot(b.x - u(e).x, b.y - u(e).y); expect((Math.sin(a) * (b.x - u(e).x) - Math.cos(a) * (b.y - u(e).y)) / l).toBeGreaterThan(.99) }
  }
})
it('prompt maestro: rótulos solo si se piden, portero adelantado y porterías reales se respetan', () => {
  const dib = (texto: string, elements: any[], arrows: any[] = []) => sanitizeDiagramResult({ half: 'completa', arrows, elements }, 'Tarea', texto).elements
  const seis = [{ type: 'jugador', x: 50, y: 50, label: '6' }, { type: 'jugador', x: 30, y: 50, label: '1' }]
  const rot = (t: string) => dib(t, seis).filter((e: any) => e.type === 'jugador').map((e: any) => e.label)
  expect(rot('3 contra 2. El jugador 1 pasa al pívot')).toEqual(['', '']); expect(rot('Pon un 6 solo al pívot')).toEqual(['6', '']); expect(rot('Numera a los jugadores')).toEqual(['6', '1'])
  for (const t of ['No pongas números', 'sin dorsales', 'Juego con números impares', 'pon un 3 contra 2']) expect(rotulosPedidos(t)('3')).toBe(false)
  const p = dib('', [{ type: 'portero', x: 22, y: 50 }, { type: 'jugador', x: 60, y: 50 }]).find((e: any) => e.type === 'portero'); expect(p.x).toBe(22) // adelantado a propósito
  const g = (texto: string, x: number) => dib(texto, [{ type: 'porteriaGrande', x, y: 50, rotation: 0 }, { type: 'jugador', x: 60, y: 50 }]).filter((e: any) => e.type === 'porteriaGrande').length
  expect([g('', 4), g('porterías portátiles', 4), g('', 12), g('dos porterías portátiles', 12), g('', 30)]).toEqual([0, 0, 0, 1, 1])
  const mini = (rotation?: number, arrows: any[] = []) => { const e = dib('', [{ type: 'porteria', x: 50, y: 50, rotation }, { type: 'jugador', x: 80, y: 50 }], arrows).find((e: any) => e.type === 'porteria'); expect(e).not.toHaveProperty('giroDado'); return e.rotation }
  expect(mini()).toBe(0); expect(mini(180)).toBe(180); expect(mini(180, [{ kind: 'tiro', points: [{ x: 80, y: 50 }, { x: 52, y: 50 }] }])).toBe(0)
})
it('cambiar de espacio u orientación no mueve las piezas de su sitio en la pista', () => {
  const d = { orientation: 'horizontal', half: 'completa', elements: [{ id: 'a', type: 'jugador', x: 80, y: 30, rotation: 90 }], arrows: [{ points: [{ x: 80, y: 30 }, { x: 60, y: 10 }] }], zones: [{ x: 60, y: 10, w: 20, h: 30 }], fotogramas: [{ a: { x: 70, y: 40 } }] }
  const m = cambiarEspacio(d, { half: 'derecha' }); expect(m.elements[0]).toMatchObject({ x: 60, y: 30, rotation: 90 }); expect(m.zones[0].w).toBeCloseTo(40); expect(m.fotogramas[0].a.x).toBeCloseTo(40)
  expect(seVe(m, m.elements[0])).toBe(true); const otra = cambiarEspacio(d, { half: 'izquierda' }); expect(seVe(otra, otra.elements[0])).toBe(false)
  let v: any = cambiarEspacio(m, { orientation: 'vertical' }); expect(v.elements[0].rotation).toBe(0)
  v = cambiarEspacio(cambiarEspacio(v, { half: 'completa' }), { orientation: 'horizontal' })
  expect(v.elements[0].x).toBeCloseTo(80); expect(v.elements[0].y).toBeCloseTo(30); expect(v.elements[0].rotation).toBe(90); expect(v.arrows[0].points[1].x).toBeCloseTo(60)
})
describe('series', () => {
  it('no cuenta descanso tras la última', () => { expect([segSeries(x), minSeries(x), textoSeries(x), minSeries({ n: 3, trabajo: 1.5, descanso: 0 })]).toEqual([900, 15, "4 × 3' (descanso 1')", 5]) })
  it('sabe en qué serie va y cuánto le queda', () => {
    expect(faseSerie(x, 0)).toEqual({ serie: 1, descansa: false, quedan: 180 }); expect(faseSerie(x, 180)).toEqual({ serie: 1, descansa: true, quedan: 60 })
    expect(faseSerie(x, 240)).toEqual({ serie: 2, descansa: false, quedan: 180 }); expect(faseSerie(x, 899)).toEqual({ serie: 4, descansa: false, quedan: 1 }); expect(faseSerie(x, 900)).toBeNull()
  })
  it('marca el cronómetro, sale en el texto, se copia y sobrevive a la copia de seguridad', () => {
    const s = con('2026-12-01', [15]); s.bloques[1].tareas[0].series = x
    expect(pasos(s)[0].plan).toBe(900); expect(textoSesion(s)).toContain('4 × 3'); expect(copiarSesion(s).bloques[1].tareas[0].series).toEqual(x)
    expect(copia({ sesiones: [s] }).sesiones[0].bloques[1].tareas[0].series).toEqual(x)
    ;(s.bloques[1].tareas[0] as any).series = { n: 0, trabajo: 'a' }; expect(copia({ sesiones: [s] }).sesiones[0].bloques[1].tareas[0].series).toBeUndefined()
  })
})
describe('recorte', () => {
  it('reparte el recorte y cuenta las pausas', () => {
    const s = con('2026-12-01', [40, 20, 20]); s.bloques[1].pausaMin = 5; s.bloques[2].tareas = [tareaEnSesion(nuevaTarea({ duracionMin: 5 }))]
    expect(minutosPausas(s)).toBe(5); const r = proponerRecorte(s, 70); aplicarRecorte(s, r)
    const m = s.bloques.flatMap(b => b.tareas.map(t => t.duracionMin!)); expect(m.reduce((a, b) => a + b, 0) + 5).toBe(70); expect(m[0]).toBeGreaterThan(m[1]); expect(m[3]).toBeGreaterThanOrEqual(3)
  })
  it('quita series enteras y no baja de la mitad', () => {
    const s = con('2026-12-01', [15, 10]); s.bloques[1].tareas[0].series = x; aplicarRecorte(s, proponerRecorte(s, 1))
    expect(s.bloques[1].tareas.map(t => [t.duracionMin, t.series?.n])).toEqual([[7, 2], [5, undefined]])
  })
  it('no quita una serie si no ahorra ningún minuto', () => { const s = con('2026-12-01', [1, 10]); s.bloques[1].tareas[0].series = { n: 2, trabajo: 0.1, descanso: 0 }; expect(Object.values(proponerRecorte(s, 8))).toEqual([2, 7]) })
  it('si cabe, no toca nada', () => { const s = con('2026-12-01', [10]); expect(Object.values(proponerRecorte(s, 60))).toEqual([10]) })
})
describe('colecciones y vídeo', () => {
  it('filtra por cualquiera de las elegidas', () => {
    const ts = [nuevaTarea({ id: 'a', colecciones: ['MD-1'] }), nuevaTarea({ id: 'b', colecciones: ['Salida'] }), nuevaTarea({ id: 'c' })]
    expect(buscar(ts, { ...sinFiltros, colecciones: ['MD-1', 'Salida'] }).map(t => t.id).sort()).toEqual(['a', 'b']); expect(copia({ tareas: ts }).tareas[0].colecciones).toEqual(['MD-1'])
  })
  it('solo abre enlaces web', () => { expect(['youtu.be/abc', 'https://x.com/v', 'javascript:alert(1)', 'data:text/html,x', 'nota suelta', ''].map(enlaceVideo)).toEqual(['https://youtu.be/abc', 'https://x.com/v', null, null, null, null]) })
})
describe('objetivo de la semana', () => {
  it('al juntar gana el más reciente y la copia antigua no borra nada', () => {
    const d = (objetivos?: any) => ({ tareas: [], sesiones: [], historial: [], borradas: {}, objetivos }), a = { temas: { Defensa: 40 }, ts: 1 }, b = { temas: { Defensa: 20 }, ts: 2 }
    expect(planJuntar(d({ l: a }), d({ l: b }))).toMatchObject({ objetivos: { l: b }, cambianObjetivos: true }); expect(planJuntar(d({ l: b }), d({ l: a }))).toMatchObject({ objetivos: { l: b }, cambianObjetivos: false })
    expect(planJuntar(d({ l: a }), copia({}))).toMatchObject({ objetivos: { l: a }, cambianObjetivos: false }); expect(copia({ objetivos: { l: a, roto: 3 } }).objetivos).toEqual({ l: a })
  })
})
describe('campograma con posiciones', () => {
  const d0 = { elements: [{ id: 'a', x: 0, y: 0, color: 'rojo' }, { id: 'b', x: 50, y: 50, color: 'azul' }], arrows: [], zones: [] }
  const mueve = (d: any, k: number, id: string, p: any) => cambiarEnPosicion(d, k, { elements: enPosicion(d, k).elements.map((e: any) => (e.id === id ? { ...e, ...p } : e)) })
  const d = mueve(anadirPosicion(d0), 1, 'a', { x: 100 })
  it('mover en la 2 no cambia la 1; lo que no se mueve sigue a la 1', () => {
    expect([d.elements[0].x, enPosicion(d, 1).elements[0].x]).toEqual([0, 100]); expect(enPosicion(mueve(d, 0, 'b', { x: 60 }), 1).elements[1].x).toBe(60)
    expect(mueve(d, 1, 'a', { color: 'verde' }).elements[0]).toMatchObject({ x: 0, color: 'verde' })
  })
  it('quitar una posición no mueve la siguiente; altas y bajas van a todas', () => {
    const t = mueve(anadirPosicion(d), 2, 'b', { y: 0 }), q = quitarPosicion(t, 1); expect(enPosicion(q, 1).elements).toEqual(enPosicion(t, 2).elements)
    expect(enPosicion(cambiarEnPosicion(d, 1, { elements: [] }), 0).elements).toEqual([])
  })
  it('anima de una a otra y vuelve a empezar', () => { expect([0, 1300, 2000, 4000].map(ms => enInstante(d, ms).elements[0].x)).toEqual([0, 50, 100, 0]) })
})
describe('carga y asistencia', () => {
  it('usa los minutos reales, luego los previstos y, en un partido, la duración', () => {
    const s = con('2026-12-01', [20, 10], { rpe: 5 }); s.bloques[1].tareas[0].segReales = 30 * 60
    expect([carga(s), carga({ ...s, rpe: undefined }), carga(con('2026-12-01', [], { rpe: 8, duracionPrevista: 60 })), carga(con('2026-12-01', [], { rpe: 8 }))]).toEqual([200, null, 480, null])
    expect(copiarSesion(s).rpe).toBeUndefined(); expect(copiarSesion(s, {}, true).rpe).toBe(5); expect(copia({ sesiones: [{ ...s, rpe: 99 }] }).sesiones[0].rpe).toBeUndefined()
  })
  it('agrupa por semana sin lo futuro ni plantillas', () => {
    expect(cargaPorSemana([con('2026-12-21', [10], { rpe: 5 }), con('2026-12-27', [10]), con('2026-12-30', [10], { rpe: 9 }), con('2026-12-22', [10], { rpe: 9, plantilla: true })], '2026-12-28')).toEqual([{ lunes: '2026-12-21', carga: 50, con: 1, sin: 1 }])
  })
  it('cuenta desde el primer día de cada uno y marca ausencias seguidas', () => {
    const j = (id: string) => ({ id, nombre: id, portero: false }), s = (fecha: string, asistencia?: string[]) => ({ ...nuevaSesion(), fecha, asistencia })
    const h = historialAsistencia([s('2026-12-04', ['a', 'c']), s('2026-12-01', ['a', 'b']), s('2026-12-02', ['a']), s('2026-12-03'), s('2027-01-01', ['b'])], ['a', 'b', 'c', 'd'].map(j), '2026-12-28')
    expect(h.map(q => [q.jugador.id, q.vino, q.total, q.pct, q.racha])).toEqual([['d', 0, 3, 0, 3], ['b', 1, 3, 33, 2], ['a', 3, 3, 100, 0], ['c', 1, 1, 100, 0]])
  })
})
