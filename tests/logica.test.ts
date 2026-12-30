import { describe, expect, it } from 'vitest'
import { buscar, candidatos, sinFiltros, formato } from '../src/search'
import { alternativas, raiz } from '../src/sinonimos'
import { nuevaTarea, nuevaSesion, tareaEnSesion, validarCopia, actualizada, mismaTarea } from '../src/db'
import { validar } from '../src/ia/generar'
import { limpiarTexto } from '../src/limpieza'
import { diasDesde, horario, jugadoresNecesarios, avisoAsistencia, usoPorTarea } from '../src/plan'
import { partesUsuario } from '../src/ia/gemini'
import { comprobar, validarDecisiones, validarPlan } from '../src/ia/sesion'

const t = (o: any) => nuevaTarea({ descripcion: 'x'.repeat(60), ...o })
const bib = [
  t({ id: 'a', nombre: 'Salida de presión con pívot', seccion: 'PARTE PRINCIPAL', objetivos: 'iniciar jugada' }),
  t({ id: 'b', nombre: 'Rondo central', seccion: 'CALENTAMIENTO' }),
  t({ id: 'c', nombre: 'Remate a puerta', seccion: 'PARTE PRINCIPAL', archivada: true }),
  t({ id: 'd', nombre: 'Salida de presión con pívot', estado: 'duplicada' }),
]
describe('búsqueda', () => {
  it('ignora tildes y mayúsculas', () => expect(buscar(bib, { ...sinFiltros, q: 'PIVOT' }).map(x => x.id)).toEqual(['a']))
  it('usa sinónimos y raíces (pivote = pívot, iniciar = salida)', () => { expect(buscar(bib, { ...sinFiltros, q: 'pivote' }).map(x => x.id)).toEqual(['a']); expect(alternativas('iniciar')).toContain(raiz('salida')) })
  it('oculta archivadas y duplicadas salvo que se pidan', () => { expect(buscar(bib, sinFiltros).map(x => x.id).sort()).toEqual(['a', 'b']); expect(buscar(bib, { ...sinFiltros, verArchivadas: true, verDuplicadas: true })).toHaveLength(4) })
  it('todas las palabras deben coincidir', () => expect(buscar(bib, { ...sinFiltros, q: 'rondo pivot' })).toHaveLength(0))
  it('combina filtros', () => expect(buscar(bib, { ...sinFiltros, secciones: ['CALENTAMIENTO'] }).map(x => x.id)).toEqual(['b']))
  it('candidatos respeta sección y exclusiones', () => { expect(candidatos(bib, 'rondo', 'CALENTAMIENTO', new Set()).map(x => x.id)).toContain('b'); expect(candidatos(bib, 'rondo', 'CALENTAMIENTO', new Set(['b'])).map(x => x.id)).not.toContain('b') })
  it('formato extrae "3 vs 3" del nombre', () => expect(formato(t({ nombre: 'Juego 3 vs 3 en 20x20' }))).toBe('3 vs 3'))
})
describe('validación de la IA', () => {
  const ok = { nombre: 'n', objetivo_general: 'o', desarrollo: 'd', organizacion: 'g', reglas: ['r'], consignas: ['c'], progresiones: ['p'], regresiones: ['q'], campograma: { elements: [{}, {}] } }
  it('acepta una tarea completa', () => expect(validar(ok)).toEqual([]))
  it('detecta campos que faltan', () => expect(validar({ nombre: 'x' }).length).toBeGreaterThan(3))
  it('rechaza esquema sin elementos', () => expect(validar({ ...ok, campograma: { elements: [] } })).toHaveLength(1))
  it('valida el plan de sesión', () => { expect(validarPlan({ objetivo_principal: 'o', bloques: [{ huecos: [{ consulta: 'q', duracion_min: 10 }] }] })).toEqual([]); expect(validarPlan({})).not.toEqual([]) })
  it('valida decisiones: id debe estar entre candidatos', () => {
    const c = new Map([[0, [bib[0]]]])
    expect(validarDecisiones({ decisiones: [{ hueco: 0, tipo: 'biblioteca', tarea_id: 'a', duracion_min: 10 }] }, c)).toEqual([])
    expect(validarDecisiones({ decisiones: [{ hueco: 0, tipo: 'biblioteca', tarea_id: 'zzz', duracion_min: 10 }] }, c)).toHaveLength(1)
    expect(validarDecisiones({ decisiones: [] }, c)).toHaveLength(1)
  })
})
describe('sesión', () => {
  it('avisa de duración, bloques vacíos y repetidas', () => {
    const s = nuevaSesion(); const st = tareaEnSesion(bib[0]); st.duracionMin = 20; s.bloques[0].tareas.push(st, { ...st, uid: 'otro' })
    const a = comprobar(s, { texto: '', duracion: '90' }).join(' | ')
    expect(a).toMatch(/40 min/); expect(a).toMatch(/vacío/); expect(a).toMatch(/repetidas/)
  })
  it('la tarea de sesión es una copia: cambiarla no toca el original', () => { const st = tareaEnSesion(bib[1]); st.snapshot.nombre = 'cambiado'; expect(bib[1].nombre).toBe('Rondo central') })
})
describe('copia de seguridad', () => {
  it('rechaza ficheros que no son copias', () => { expect(() => validarCopia({})).toThrow(); expect(() => validarCopia(null)).toThrow() })
  it('normaliza y descarta elementos dañados', () => {
    const r = validarCopia({ formato: 'session-studio-copia', tareas: [{ id: 'x', nombre: 'a', etiquetas: null }, { nombre: 'sin id' }, 5], sesiones: [{ id: 's', bloques: [{ tareas: [{ snapshot: { id: 'x' } }, { snapshot: null }] }] }, { id: 'malo' }] })
    expect(r.tareas).toHaveLength(1); expect(r.tareas[0].etiquetas).toEqual([]); expect(r.sesiones).toHaveLength(1); expect(r.sesiones[0].bloques[0].tareas).toHaveLength(1); expect(r.descartadas).toBe(3)
  })
})

describe('limpieza de texto', () => {
  it('une líneas cortadas, pega la numeración y quita viñetas sueltas', () => {
    expect(limpiarTexto('1.\nCUERDA\n2.\nPUSH UP\n•\nUn equipo hace\nde Noia, el otro.')).toBe('1. CUERDA\n2. PUSH UP\nUn equipo hace de Noia, el otro.')
  })
  it('respeta párrafos y frases terminadas', () => { expect(limpiarTexto('Se juega 5x5.\nluego se cambia\n\n\n\nFin')).toBe('Se juega 5x5.\nluego se cambia\n\nFin') })
})
describe('horario, asistencia y uso', () => {
  it('calcula horas con pausas entre bloques', () => {
    const s = nuevaSesion(); s.horaInicio = '17:30'; s.bloques[0].pausaMin = 3
    const a = tareaEnSesion(t({ duracionMin: 12 })), b = tareaEnSesion(t({ duracionMin: 20 })); s.bloques[0].tareas.push(a); s.bloques[1].tareas.push(b)
    const h = horario(s)!; expect(h.tareas[a.uid]).toEqual({ ini: '17:30', fin: '17:42' }); expect(h.tareas[b.uid]).toEqual({ ini: '17:45', fin: '18:05' })
  })
  it('sin hora de inicio no hay horario', () => { expect(horario(nuevaSesion())).toBeNull() })
  it('estima jugadores y avisa solo si faltan', () => {
    expect(jugadoresNecesarios(t({ nombre: '4 vs 4 en 20 x 20' }))).toBe(8)
    expect(jugadoresNecesarios(t({ nombre: '3 vs 3 + 2 comodines (pívots) por equipo + porteros' }))).toBe(10)
    expect(jugadoresNecesarios(t({ nombre: '4 vs 4 + 1 comodín' }))).toBe(9)
    expect(jugadoresNecesarios(t({ nombre: '3 vs 3 + un comodín por equipo' }))).toBe(8)
    expect(jugadoresNecesarios(t({ nombre: '3 vs 3 + pívot (5 vs 5 + porteros)' }))).toBe(10)
    expect(jugadoresNecesarios(t({ nombre: 'Partido (rechaces tras 1 vs 1)' }))).toBeNull()
    expect(avisoAsistencia(t({ nombre: '5 vs 5' }), 8, null)).toMatch(/10/); expect(avisoAsistencia(t({ nombre: '5 vs 5' }), 12, null)).toBeNull()
    expect(avisoAsistencia(t({ nombre: 'Salida con portero' }), 10, 0)).toMatch(/portero/)
  })
  it('cuenta usos, última fecha y notas', () => {
    const x = t({ id: 'a' }), s1 = nuevaSesion(), s2 = nuevaSesion(); s1.fecha = '2026-12-01'; s2.fecha = '2026-12-10'
    s1.bloques[0].tareas.push(tareaEnSesion(x)); const u = tareaEnSesion(x); u.nota = 'funcionó'; s2.bloques[0].tareas.push(u)
    const r = usoPorTarea([s1, s2]).get('a')!; expect(r.veces).toBe(2); expect(r.ultima).toBe('2026-12-10'); expect(r.notas[0].nota).toBe('funcionó')
  })
})

describe('diasDesde', () => { it('hoy son 0 días y nunca negativo', () => { expect(diasDesde(new Date().toISOString().slice(0, 10))).toBe(0); expect(diasDesde('2999-01-01')).toBe(0) }) })

describe('filtros material y jugadores', () => {
  const ts = [t({ id: 'm1', nombre: '4 vs 4 con porterías', material: 'Conos y petos' }), t({ id: 'm2', nombre: '5 vs 5 amplio', material: 'Balones' }), t({ id: 'm3', nombre: 'Rondo libre', material: 'balones' })]
  it('filtra por material sin acentos ni mayúsculas', () => expect(buscar(ts, { ...sinFiltros, material: 'PETOS' }).map(x => x.id)).toEqual(['m1']))
  it('filtra por jugadores disponibles y conserva las sin dato', () => expect(buscar(ts, { ...sinFiltros, jugMax: 8 }).map(x => x.id).sort()).toEqual(['m1', 'm3']))
})

describe('foto en la petición a Gemini', () => {
  it('sin foto solo texto; con foto añade inlineData', () => {
    expect(partesUsuario('hola')).toEqual([{ text: 'hola' }])
    expect(partesUsuario('hola', { mime: 'image/jpeg', data: 'QUJD' })[1]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } })
  })
})

import { sumarDias, textoSesion } from '../src/plan'
describe('enviar y repetir sesión', () => {
  it('suma semanas cruzando mes y cambio de hora', () => { expect(sumarDias('2026-12-28', 7)).toBe('2027-01-04'); expect(sumarDias('2027-03-26', 7)).toBe('2027-04-02') })
  it('escribe horas, tareas y omite bloques vacíos', () => {
    const t = { uid: 't', duracionMin: 10, snapshot: { nombre: 'Rondo' } }
    const txt = textoSesion({ nombre: 'MD-2', fecha: '2027-01-04', horaInicio: '20:00', bloques: [{ uid: 'a', nombre: 'Calentamiento', tareas: [t] }, { uid: 'b', nombre: 'Vacío', tareas: [] }] } as any)
    expect(txt).toContain("• 20:00 Rondo (10')"); expect(txt).toContain('04/01/2027'); expect(txt).not.toContain('Vacío')
  })
})

import { alternativasPara, diaPartido, sinTocar } from '../src/plan'
import { planJuntar } from '../src/juntar'
describe('hoy somos menos', () => {
  it('propone solo tareas que salen, de la misma parte y no descartadas', () => {
    const o = t({ id: 'o', nombre: '5 vs 5 salida de presión', seccion: 'PARTE PRINCIPAL' })
    const todas = [o, t({ id: 'si', nombre: '4 vs 4 salida de presión', seccion: 'PARTE PRINCIPAL' }), t({ id: 'grande', nombre: '6 vs 6', seccion: 'PARTE PRINCIPAL' }), t({ id: 'otra', nombre: '3 vs 3', seccion: 'CALENTAMIENTO' }), t({ id: 'sindato', nombre: 'Salida de presión', seccion: 'PARTE PRINCIPAL' })]
    expect(alternativasPara(todas, o, 9, null, new Set()).map(x => x.id)).toEqual(['si'])
    expect(alternativasPara(todas, o, 9, null, new Set(), new Map([['si', { veces: 1, ultima: '', notas: [], valoracion: 'descartar' }]]))).toEqual([])
  })
})
describe('mes', () => {
  const s = (fecha: string, extra: any = {}) => ({ ...nuevaSesion(), fecha, ...extra })
  it('cuenta los días hasta el partido', () => {
    const ss = [s('2027-01-09', { intensidad: 'partido' })]
    expect(diaPartido(ss, '2027-01-07')).toBe('MD-2'); expect(diaPartido(ss, '2027-01-09')).toBe('Partido'); expect(diaPartido(ss, '2027-01-10')).toBeNull(); expect(diaPartido(ss, '2026-12-01')).toBeNull()
  })
  it('lista lo que lleva 3 semanas sin trabajarse', () => {
    const a = s('2027-01-05'); a.bloques[0].tareas.push(tareaEnSesion(t({ nombre: 'Rondo' })))
    const b = s('2026-12-01'); b.bloques[0].tareas.push(tareaEnSesion(t({ nombre: 'Finalización' })))
    const r = sinTocar([a, b], '2027-01-10'); expect(r.map(x => x.tema)).not.toContain('Posesión'); expect(r.find(x => x.tema === 'Finalización')!.ultima).toBe('2026-12-01')
  })
})
describe('juntar dispositivos', () => {
  const ses = (id: string, modificada: number) => ({ ...nuevaSesion(), id, modificada })
  const datos = (p: any = {}) => ({ tareas: [], sesiones: [], historial: [], borradas: {}, ...p })
  it('gana lo más reciente y lo borrado no reaparece', () => {
    const p = planJuntar(datos({ sesiones: [ses('vieja', 10), ses('mia', 50), ses('borradaAlli', 10)], borradas: { borradaAqui: 100 } }),
      datos({ sesiones: [ses('vieja', 20), ses('mia', 40), ses('borradaAqui', 90), ses('nueva', 5)], borradas: { borradaAlli: 30 } }))
    expect(p.sesiones.map(x => x.id)).toEqual(['vieja', 'nueva']); expect(p.quitarSesiones.map(x => x.id)).toEqual(['borradaAlli'])
  })
  it('una tarea importada sin tocar no pisa una editada, aunque se instalara después', () => {
    const editada = t({ id: 'x', origen: 'importada', creada: 1000, modificada: 9000 }), intacta = t({ id: 'x', origen: 'importada', creada: 50000, modificada: 50000 })
    expect(planJuntar(datos({ tareas: [editada] }), datos({ tareas: [intacta] })).tareas).toEqual([])
    expect(planJuntar(datos({ tareas: [intacta] }), datos({ tareas: [editada] })).tareas).toHaveLength(1)
  })
})

describe('contenidos a mano', () => {
  it('lo puesto a mano sustituye a lo deducido, también en sesiones ya creadas', () => {
    const lib = t({ id: 'r', nombre: 'Rondo' }), se = { ...nuevaSesion(), fecha: '2027-01-05' }; se.bloques[0].tareas.push(tareaEnSesion(lib))
    const r = sinTocar([se], '2027-01-10', 21, [{ ...lib, temas: ['Finalización', 'Juego de pívot'] }])
    expect(r.map(x => x.tema)).toContain('Posesión'); expect(r.map(x => x.tema)).not.toContain('Finalización'); expect(r.map(x => x.tema)).not.toContain('Juego de pívot')
  })
})

describe('biblioteca corregida', () => {
  const datos = { nombre: 'Nuevo', seccion: 'CALENTAMIENTO', grafico: './img-tareas/a.png' }
  const base = { origen: 'importada' as const, nombre: 'Viejo', creada: 1 }
  it('no repite una tarea que ya se creó con «Pegar JSON»', () => {
    const r = { nombre_original: 'Rondo', descripcion: 'Dos al medio con 1 toque.\nObjetivos: Técnica.' }
    expect(mismaTarea(nuevaTarea({ nombre: 'rondo', descripcion: 'Dos al medio con 1 toque.' }), r)).toBe(true)
    expect(mismaTarea(nuevaTarea({ nombre: 'Rondo', descripcion: 'Tres al medio.' }), r)).toBe(false)
    expect(mismaTarea(nuevaTarea({ nombre: 'Rondo' }), r)).toBe(false)
  })
  it('actualiza lo que no se ha tocado', () => expect(actualizada(nuevaTarea({ ...base, modificada: 1 }), datos)?.nombre).toBe('Nuevo'))
  it('en lo editado solo repone dibujo y parte que faltaban', () => {
    const r = actualizada(nuevaTarea({ ...base, modificada: 2 }), datos)!
    expect([r.nombre, r.grafico, r.seccion]).toEqual(['Viejo', './img-tareas/a.png', 'CALENTAMIENTO'])
  })
  it('no pisa un esquema dibujado ni tareas propias', () => {
    expect(actualizada(nuevaTarea({ ...base, modificada: 2, seccion: 'X', grafico: 'data:x', campograma: {} }), datos)).toBeNull()
    expect(actualizada(nuevaTarea({ ...base, origen: 'manual', modificada: 1 }), datos)).toBeNull()
  })
})
