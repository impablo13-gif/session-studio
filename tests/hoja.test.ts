import { afterEach, describe, expect, it, vi } from 'vitest'
import { nuevaTarea } from '../src/db'
import { aSesion, casar, dibujoCorto, interpretar, leerHoja } from '../src/ia/hoja'
import { hoyISO } from '../src/fecha'
const gem = vi.hoisted(() => ({ generarJSON: vi.fn() }))
vi.mock('../src/ia/gemini', async o => ({ ...(await o<any>()), generarJSON: gem.generarJSON }))
afterEach(() => gem.generarJSON.mockReset())
const tar = (p: any = {}) => ({ texto_leido: '4x3 fin 12\'', dibujo: '', nombre: '4 vs 3 y finalización', descripcion: 'Atacan cuatro contra tres.', duracion_min: "12'", reglas: ['dos toques'], consulta: '4 vs 3 finalización', deducido: ['espacio'], dudas: [], ...p })
const hoja = (ts: any[], p: any = {}) => ({ nombre: 'Martes', fecha: '2026-12-29', hora: '9:30', jugadores: '14', porteros: 2, objetivo: '', observaciones: '', dudas: [], bloques: [{ nombre: '', seccion: 'parte principal', tareas: ts }], ...p })
const jug = (n: number) => ({ elements: Array.from({ length: n }, (_, i) => ({ type: 'jugador', x: i * 9, y: 50, color: i < 4 ? 'rojo' : 'blanco' })), arrows: [], zones: [] })
const bib = [nuevaTarea({ id: 'b1', nombre: '4 vs 3 con finalización', descripcion: 'Cuatro atacantes contra tres defensores con finalización en portería grande.' })]

describe('leer una hoja', () => {
  it('normaliza lo que devuelve la IA', () => {
    const l = interpretar(hoja([tar(), {}, tar({ nombre: '', descripcion: '', texto_leido: 'rondo [?]', duracion_min: null })]))
    expect([l.fecha, l.horaInicio, l.jugadores, l.filas.length, l.bloques]).toEqual(['2026-12-29', '09:30', 14, 2, ['PARTE PRINCIPAL']])
    expect(l.filas[0]).toMatchObject({ min: 12, leida: { reglas: '- dos toques', seccion: 'PARTE PRINCIPAL', estado: 'pendiente_revision' } }); expect(l.filas[1]).toMatchObject({ min: null, leida: { nombre: 'rondo [?]' } })
  })
  it('una fecha imposible o una respuesta rota no rompen nada', () => {
    const l = interpretar(hoja([tar()], { fecha: '2026-02-31', hora: '27:00', jugadores: 'muchos' })); expect([l.fecha, l.horaInicio, l.jugadores, l.avisos.length]).toEqual([hoyISO(), '', null, 1])
    for (const x of [null, [], 'x', { bloques: 3 }, { bloques: [null, { tareas: [null] }] }]) expect(interpretar(x).filas).toEqual([])
  })
  it('solo acepta tareas que eran candidatas', () => {
    const f = interpretar(hoja([tar(), tar()])).filas.map(x => ({ ...x, cands: bib }))
    expect(casar(f, { parejas: [{ tarea: 0, id: 'inventada' }, { tarea: 1, id: 'b1', adaptacion: 'más corto' }] }).map(x => x.elegida)).toEqual(['', 'b1']); expect(casar(f, null)).toEqual(f)
  })
  it('detecta dibujos con menos jugadores que el formato', () => { const x = nuevaTarea({ nombre: '4 vs 3' }); expect([dibujoCorto(x, jug(6)), dibujoCorto(x, jug(7)), dibujoCorto(x, undefined), dibujoCorto(nuevaTarea({ nombre: 'Rondo' }), jug(2))]).toEqual([true, false, true, false]) })
  it('recorrido completo: una de la biblioteca y otra creada con su campograma, corrigiendo el dibujo incompleto', async () => {
    gem.generarJSON.mockResolvedValueOnce(hoja([tar(), tar({ nombre: '4 vs 3 raro', duracion_min: 8 })])).mockResolvedValueOnce({ parejas: [{ tarea: 0, id: 'b1', adaptacion: 'a dos toques' }, { tarea: 1, id: null }] })
      .mockResolvedValueOnce({ campogramas: [{ tarea: 0, esquema: jug(5) }] }).mockResolvedValueOnce({ campogramas: [{ tarea: 0, esquema: jug(7) }] })
    const l = await leerHoja([{ mime: 'image/jpeg', data: 'x' }], '', bib, () => {}); const { sesion, nuevas } = aSesion(l), ts = sesion.bloques[0].tareas
    expect(ts.map(t => [t.tareaId, t.tipo, t.duracionMin])).toEqual([['b1', 'adaptada', 12], [nuevas[0].id, 'generada', 8]])
    expect(nuevas).toHaveLength(1); expect(nuevas[0].campograma.elements).toHaveLength(7); expect(gem.generarJSON).toHaveBeenCalledTimes(4)
  })
  it('si se agota la cuota a mitad conserva lo leído', async () => {
    gem.generarJSON.mockResolvedValueOnce(hoja([tar()])).mockRejectedValue(new Error('Límite de uso alcanzado.'))
    const l = await leerHoja([], '', bib, () => {}); expect(l.filas).toHaveLength(1); expect(l.avisos).toHaveLength(2); expect(aSesion(l).nuevas[0].descripcion).toBe('Atacan cuatro contra tres.')
  })
  it('sin tareas legibles reintenta una vez y lo explica', async () => { gem.generarJSON.mockResolvedValue({ bloques: [] }); await expect(leerHoja([], '', bib, () => {})).rejects.toThrow(/No se ha podido leer/); expect(gem.generarJSON).toHaveBeenCalledTimes(2) })
})
import { parecidas } from '../src/ia/hoja'
it('propone primero las del mismo formato, sin repetir', () => {
  const d = 'Rondo en cuadrado con cambio de roles cuando se pierde el balón.', ts = ['Rondo 8 vs 3 con 4 vs 2', 'Rondo 4 vs 2', 'Rondo 3 vs 1', 'RONDOS 4-2', 'Rondo 24 x 20'].map((nombre, i) => nuevaTarea({ id: 'r' + i, nombre, descripcion: d }))
  const p = parecidas(ts, nuevaTarea({ nombre: 'Rondo 4 vs 2' })); expect(p.slice(0, 2).map(x => x.id).sort()).toEqual(['r1', 'r3']); expect(new Set(p.map(x => x.id)).size).toBe(p.length)
})
