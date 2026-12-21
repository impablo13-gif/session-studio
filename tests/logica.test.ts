import { describe, expect, it } from 'vitest'
import { buscar, candidatos, sinFiltros, formato } from '../src/search'
import { alternativas, raiz } from '../src/sinonimos'
import { nuevaTarea, nuevaSesion, tareaEnSesion, validarCopia } from '../src/db'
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
