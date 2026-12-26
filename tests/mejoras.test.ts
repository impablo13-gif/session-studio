import { describe, expect, it, vi, afterEach } from 'vitest'
import { nuevaSesion, nuevaTarea, tareaEnSesion, validarCopia, type Sesion } from '../src/db'
import { copiarSesion } from '../src/copias'
import { hoyISO, isoLocal } from '../src/fecha'
import { planRestaurar } from '../src/juntar'
import { usoPorTarea } from '../src/plan'

const t = (o: any = {}) => nuevaTarea({ ...o })
const conTareas = (fecha: string, ts: any[], extra: Partial<Sesion> = {}): Sesion => { const s = { ...nuevaSesion(), fecha, ...extra }; s.bloques[1].tareas = ts.map(x => ({ ...tareaEnSesion(x), ...(x._st ?? {}) })); return s }
afterEach(() => { vi.useRealTimers() })

describe('fecha local', () => {
  it('de madrugada es el día del reloj, no el de UTC', () => {
    expect(isoLocal(new Date(2026, 11, 25, 0, 20))).toBe('2026-12-25')
    vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 6, 10, 0, 30)); expect(hoyISO()).toBe('2026-07-10'); expect(nuevaSesion().fecha).toBe('2026-07-10')
  })
})
describe('copiar sesiones', () => {
  const o = conTareas('2026-12-01', [t({ id: 'a' })], { balance: 'bien' }); Object.assign(o.bloques[1].tareas[0], { nota: 'n', valoracion: 'repetir', adaptacion: 'x' })
  it('no arrastra lo que pasó ese día, pero sí la adaptación', () => {
    const c = copiarSesion(o, { nombre: 'c' }), x = c.bloques[1].tareas[0]
    expect([c.balance, x.nota, x.valoracion, x.adaptacion]).toEqual([undefined, undefined, undefined, 'x'])
    expect(c.id).not.toBe(o.id); expect(x.uid).not.toBe(o.bloques[1].tareas[0].uid); expect(o.balance).toBe('bien')
  })
  it('al importar un archivo conserva notas, valoración y balance', () => {
    const c = copiarSesion(o, {}, true), x = c.bloques[1].tareas[0]; expect([c.balance, x.nota, x.valoracion]).toEqual(['bien', 'n', 'repetir'])
  })
})
describe('uso', () => {
  it('lo programado no cuenta como usado', () => {
    const u = usoPorTarea([conTareas('2026-12-30', [t({ id: 'a' })]), conTareas('2026-12-28', [t({ id: 'a' })]), conTareas('2026-12-25', [t({ id: 'b' })])], '2026-12-25')
    expect(u.get('a')).toMatchObject({ veces: 0, ultima: '', proxima: '2026-12-28' }); expect(u.get('b')).toMatchObject({ veces: 1, ultima: '2026-12-25' })
  })
})
describe('restaurar copia', () => {
  const d = (p: any = {}) => ({ tareas: [], sesiones: [], historial: [], borradas: {}, ...p }), s = (id: string, modificada: number) => ({ ...nuevaSesion(), id, modificada })
  it('no pisa lo más reciente, recupera lo borrado y no quita nada', () => {
    const p = planRestaurar(d({ sesiones: [s('nueva', 90), s('soloAqui', 5)], borradas: { perdida: 80, otra: 70 } }), d({ sesiones: [s('nueva', 10), s('perdida', 10)], borradas: { soloAqui: 99 } }))
    expect(p.sesiones.map(x => x.id)).toEqual(['perdida']); expect(p.quitarSesiones).toEqual([]); expect(p.borradas).toEqual({ otra: 70 })
  })
  it('repetirla no duplica el historial', () => {
    const h = { id: 1, tareaId: 'a', ts: 5, motivo: 'm', snapshot: t({ id: 'a' }) }
    expect(planRestaurar(d({ historial: [h] }), d({ historial: [{ ...h, id: undefined }] })).historial).toEqual([])
  })
  it('una copia antigua conserva las pausas entre bloques', () => {
    const s0 = nuevaSesion(); s0.bloques[0].pausaMin = 4
    expect(validarCopia({ formato: 'session-studio-copia', tareas: [], sesiones: [JSON.parse(JSON.stringify(s0))] }).sesiones[0].bloques[0].pausaMin).toBe(4)
  })
})

import { agruparVersiones, buscar, compararVersion, sinFiltros, usaMaterial } from '../src/search'
import { avisoAsistencia, encaja, pasaUso, textoJugadores } from '../src/plan'
describe('encontrar tareas', () => {
  const ts = [t({ id: 'p', nombre: 'Salida de presión 4 vs 4' }), t({ id: 'f', nombre: 'Finalización', descripcion: 'Dos conos y petos. Disparo claro.' }), t({ id: 'm', nombre: 'X', temas: ['Finalización', 'Salida de presión'], material: 'Conos' })]
  it('filtra por contenido, deducido o puesto a mano, y exige todos', () => {
    expect(buscar(ts, { ...sinFiltros, temas: ['Finalización'] }).map(x => x.id).sort()).toEqual(['f', 'm'])
    expect(buscar(ts, { ...sinFiltros, temas: ['Finalización', 'Salida de presión'] }).map(x => x.id)).toEqual(['m'])
  })
  it('material: distingue lo escrito de lo mencionado y no confunde palabras', () => {
    expect([usaMaterial(ts[1], 'cono'), usaMaterial(ts[1], 'conos, petos'), usaMaterial(ts[2], 'conos'), usaMaterial(ts[0], 'conos'), usaMaterial(ts[1], 'aros')]).toEqual(['estimado', 'estimado', 'escrito', null, null])
    expect(() => usaMaterial(ts[1], 'a(')).not.toThrow()
  })
  it('el mínimo y máximo a mano mandan sobre el nombre', () => {
    const x = t({ nombre: '4 vs 4', jugMin: 6, jugMax: 9 })
    expect([encaja(x, 5), encaja(x, 6), encaja(x, 10), encaja(t({ nombre: 'Rondo' }), 9), encaja(t({ nombre: '4 vs 4' }), 7)]).toEqual([false, true, false, null, false])
    expect(avisoAsistencia(x, 12, null)).toMatch(/máximo/); expect(textoJugadores(x)).toBe('6 a 9 jugadores'); expect(textoJugadores(t({ nombre: '4 vs 4' }))).toMatch(/estimado/)
  })
  it('agrupa por nombre sin mezclar las que no tienen y compara antes de llamarlas iguales', () => {
    const a = t({ nombre: 'Rondo', descripcion: 'A b.', grafico: '1' }), b = t({ nombre: ' RONDO ', descripcion: 'a  B', grafico: '1' }), c = t({ nombre: 'Rondo', descripcion: 'otra', grafico: '2' })
    expect(agruparVersiones([a, t(), b, t(), c]).map(g => g.length)).toEqual([3, 1, 1])
    expect([compararVersion(a, b), compararVersion(a, c)]).toEqual(['idéntica', 'mismo nombre, otra tarea'])
  })
  it('filtra por uso y valoración', () => {
    expect(pasaUso(undefined, true, '')).toBe(true); expect(pasaUso({ veces: 0, ultima: '', proxima: '2999-01-01', notas: [] }, true, '')).toBe(true)
    expect(pasaUso({ veces: 1, ultima: hoyISO(), notas: [] }, true, '')).toBe(false); expect(pasaUso(undefined, false, 'repetir')).toBe(false)
  })
})

import { copiarSemana } from '../src/copias'
import { conHabituales } from '../src/habituales'
import { materialAuto, materialDe, minutosPorTema, textoSesion } from '../src/plan'
describe('preparar más rápido', () => {
  it('los datos habituales solo rellenan huecos y en un partido no ponen lugar ni duración', () => {
    const h = { equipo: 'Juvenil', lugar: 'Pabellón', jugadores: 12, porteros: 0 }
    expect(conHabituales({ ...nuevaSesion(), equipo: 'Otro' }, h)).toMatchObject({ equipo: 'Otro', lugar: 'Pabellón', jugadores: 12, porteros: 0 })
    expect(conHabituales({ ...nuevaSesion(), intensidad: 'partido' }, h)).toMatchObject({ equipo: 'Juvenil', lugar: '', jugadores: null })
  })
  it('copia la semana con sus días, también con cambio de hora', () => {
    const c = copiarSemana([conTareas('2027-03-23', [t()], { balance: 'x' }), conTareas('2027-03-26', [])], '2027-03-22', '2027-03-29')
    expect(c.map(s => s.fecha)).toEqual(['2027-03-30', '2027-04-02']); expect(c[0].balance).toBeUndefined()
  })
  it('suma minutos por contenido; lo puesto a mano en la biblioteca manda', () => {
    const a = t({ id: 'a', nombre: 'Rondo', duracionMin: 10 }), b = t({ id: 'b', nombre: 'Rondo y remate', duracionMin: 20 }), c = t({ id: 'c', nombre: 'Juego', duracionMin: 5 })
    const r = minutosPorTema([conTareas('2026-12-01', [a, b, c])], [{ ...a, temas: ['Defensa'] }])
    expect(Object.fromEntries(r.temas)).toEqual({ Defensa: 10, 'Posesión': 20, 'Finalización': 20 }); expect([r.total, r.sin, r.varios]).toEqual([35, 5, true])
  })
  it('reúne el material sin repetir, marca lo estimado y respeta lo escrito', () => {
    const s = conTareas('2026-12-01', [t({ nombre: 'x', material: 'Conos, 4 petos' }), t({ nombre: 'y', descripcion: 'Con conos y vallas' })])
    expect(materialAuto(s)).toEqual({ texto: 'Conos, 4 petos, vallas', estimado: true }); expect(materialDe(s)).toMatch(/estimado/)
    expect(textoSesion({ ...s, material: 'solo balones' })).toContain('Material: solo balones'); expect(materialDe({ ...s, material: '' })).toBe('')
  })
})

import { acreditar, borrarReales, desfase, pasos } from '../src/pista'
import { escribirLista, leerLista, pasarLista, repartir, sinNombres } from '../src/plantel'
import { aplicarOpciones, docDeSesion, OPC_DEF } from '../src/exportar'
import { planJuntar } from '../src/juntar'
describe('modo pista', () => {
  const s = conTareas('2026-12-25', [t({ nombre: 'A', duracionMin: 10 })], { horaInicio: '18:00' }); s.bloques[1].pausaMin = 5; s.bloques[2].tareas = [tareaEnSesion(t({ nombre: 'B', duracionMin: 20 }))]
  const [a, p, b] = pasos(s), a_las = (h: number, m: number) => new Date(2026, 11, 25, h, m)
  it('incluye las pausas entre bloques, no la última', () => { const x = structuredClone(s); x.bloques[2].pausaMin = 9; expect(pasos(x).map(q => q.min)).toEqual([10, 5, 20]); expect(p.t).toBeUndefined() })
  it('calcula retraso y adelanto con la hora de inicio', () => {
    expect([desfase(s, a.uid, 600, a_las(18, 0)), desfase(s, a.uid, 600, a_las(18, 7)), desfase(s, p.uid, 300, a_las(18, 8)), desfase(s, b.uid, -120, a_las(18, 37))]).toEqual([0, 7, -2, 2])
  })
  it('sin hora compara lo cronometrado con lo previsto', () => {
    const x = structuredClone({ ...s, horaInicio: '' }); expect(desfase(x, b.uid, 100)).toBeNull(); acreditar(x, a.uid, 780); acreditar(x, p.uid, 240); acreditar(x, p.uid, 0)
    expect(desfase(x, b.uid, 100)).toBe(2); expect(copiarSesion(x).bloques[1].tareas[0].segReales).toBeUndefined(); borrarReales(x); expect(pasos(x).every(q => q.seg === 0)).toBe(true)
  })
})
describe('lista y equipos', () => {
  const pl = leerLista('Ana (P)\nBea\n\nbea\nCris (p)\nDani\nEli\nFer', [{ id: 'x', nombre: 'Bea', portero: false }])
  it('lee la lista, conserva ids y no repite', () => { expect(pl).toHaveLength(6); expect(pl[1].id).toBe('x'); expect(leerLista(escribirLista(pl), pl)).toEqual(pl) })
  it('separa porteros y equilibra', () => {
    for (let k = 0; k < 30; k++) { const e = repartir(pl, 2); expect(e.map(x => x.length)).toEqual([3, 3]); expect(e.map(x => x.filter(id => pl.find(j => j.id === id)!.portero).length)).toEqual([1, 1]) }
    expect(repartir(pl, 4).map(x => x.length).sort()).toEqual([1, 1, 2, 2]); expect(new Set(repartir(pl, 3).flat()).size).toBe(6)
  })
  it('pasar lista ajusta los números y saca del equipo a quien falta', () => {
    const s = { ...nuevaSesion(), equipos: [['x', pl[0].id], [pl[3].id]] }; pasarLista(s, ['x', pl[0].id], pl); expect([s.jugadores, s.porteros, s.equipos]).toEqual([1, 1, [['x', pl[0].id], []]])
  })
  it('los nombres no salen salvo que se pida', () => {
    const s = { ...nuevaSesion(), asistencia: ['x'], equipos: [['x'], []] }, d = docDeSesion(s, pl)
    expect(JSON.stringify(aplicarOpciones(d, OPC_DEF))).not.toContain('Bea'); expect(JSON.stringify(aplicarOpciones(d, { ...OPC_DEF, nombres: true }))).toContain('Bea')
    expect(sinNombres(s)).not.toHaveProperty('asistencia'); expect(sinNombres(s)).not.toHaveProperty('equipos')
  })
  it('una copia antigua sin plantel vale y no borra el de aquí', () => {
    const c = validarCopia({ formato: 'session-studio-copia', tareas: [], sesiones: [] }); expect(c.plantel).toEqual([])
    expect(planJuntar({ tareas: [], sesiones: [], historial: [], borradas: {}, plantel: pl }, c).plantel).toEqual(pl)
  })
})
describe('exportar', () => {
  it('lleva reglas, consignas y material de cada tarea', () => {
    const d = docDeSesion(conTareas('2026-12-01', [t({ reglas: 'dos toques', consignas: 'perfilarse', material: 'conos' })])); expect(d.bloques[1].tareas[0].texto).toMatch(/dos toques[\s\S]*perfilarse[\s\S]*conos/)
  })
})

import { faltaCopia } from '../src/autocopia'
describe('aviso de copia', () => {
  const D = 864e5, x = { ultima: 0 as number | null, ultimoCambio: 9 * D, primerCambio: D, pospuesta: null, parada: false }
  it('solo avisa si hay cambios y han pasado más de 7 días', () => {
    expect(faltaCopia({ ...x, ultima: D }, 9.5 * D)).toBe('vieja'); expect(faltaCopia({ ...x, ultima: 5 * D }, 9.5 * D)).toBeNull(); expect(faltaCopia({ ...x, ultima: 9 * D }, 30 * D)).toBeNull()
    expect(faltaCopia({ ...x, ultima: null }, 5 * D)).toBeNull(); expect(faltaCopia({ ...x, ultima: null }, 9.5 * D)).toBe('vieja'); expect(faltaCopia({ ...x, ultima: null, ultimoCambio: 0 }, 99 * D)).toBeNull()
  })
  it('si la copia automática se para avisa sin esperar, y se puede posponer', () => {
    expect(faltaCopia({ ...x, ultima: 8 * D, parada: true }, 9 * D)).toBe('parada'); expect(faltaCopia({ ...x, ultima: 8 * D, parada: true, pospuesta: 12 * D }, 9 * D)).toBeNull()
  })
})
