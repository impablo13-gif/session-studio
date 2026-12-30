import { validarSeries, type Series } from './series'
import Dexie, { type Table } from 'dexie'
import { hoyISO } from './fecha'

export type Estado = 'extraida_completa' | 'extraida_parcialmente' | 'duplicada' | 'pendiente_revision' | 'revisada' | 'manual'
export interface Tarea {
  colecciones?: string[]     // carpetas propias del entrenador
  video?: string             // enlace a un vídeo
  id: string
  nombre: string
  descripcion: string
  objetivos: string
  observaciones: string
  seccion: string            // CALENTAMIENTO | PARTE PRINCIPAL | VUELTA A LA CALMA | ''
  espacio: string
  duracionMin: number | null
  jugadores: string
  jugMin?: number | null; jugMax?: number | null // puestos a mano: mandan sobre lo deducido del texto
  material: string
  fundamentacion?: string; contenidos?: string; comportamientos?: string
  reglas: string; consignas: string; correcciones: string
  variables: string; progresiones: string; regresiones: string; indicadores: string
  grafico: string | null     // ruta relativa a /img-tareas, o data URL del esquema editado
  campograma?: any           // esquema editable (JSON) si se dibujó/generó en la app
  graficoOriginal?: string | null // imagen importada previa, conservada al reemplazar el esquema
  etiquetas: string[]
  temas?: string[]           // contenidos puestos a mano; sin definir = deducidos del texto
  favorita: boolean
  archivada: boolean
  origen: 'importada' | 'manual' | 'ia'
  procedencia?: { ruta: string; pagina: number; sesionNum?: string | null; fecha?: string | null; extraida?: string }
  estado: Estado
  camposFaltantes: string[]
  relaciones: { tipo: string; id: string; similitud?: number }[]
  creada: number; modificada: number
}
export interface Historial { id?: number; tareaId: string; ts: number; motivo: string; snapshot: Tarea }
// Sesión: documento anidado; cada tarea incorporada lleva una COPIA (snapshot) → adaptar/archivar no altera el original ni la sesión.
export type Valoracion = 'repetir' | 'cambiar' | 'descartar'
export interface SesionTarea { series?: Series; segReales?: number /* cronometrado en el modo pista */; valoracion?: Valoracion; nota?: string; uid: string; tareaId: string | null; snapshot: Tarea; duracionMin: number | null; adaptacion: string; tipo: 'biblioteca' | 'adaptada' | 'generada'; justificacion?: string }
export interface Bloque { pausaMin?: number | null; pausaSegReales?: number; uid: string; nombre: string; objetivo: string; duracionMin: number | null; observaciones: string; tareas: SesionTarea[] }
/** Los nombres solo están en `ajustes` («plantel») de este dispositivo; la sesión guarda identificadores. */
export interface Jugador { id: string; nombre: string; portero: boolean }
/** Minutos que se quieren dedicar a cada contenido en una semana. `ts`: cuándo se fijó. */
export interface Objetivo { temas: Record<string, number>; ts: number }
export type Objetivos = Record<string, Objetivo> // por lunes de la semana
export interface Sesion { rpe?: number /* esfuerzo percibido, 1 a 10 */; asistencia?: string[]; equipos?: string[][]; horaInicio?: string; porteros?: number | null; material?: string /* sin definir = reunido de las tareas */; intensidad?: string; balance?: string; id: string; nombre: string; fecha: string; equipo: string; categoria: string; temporada: string; microciclo: string; jugadores: number | null; objetivoPrincipal: string; observaciones: string; origen?: 'manual' | 'ia'; plantilla?: boolean; justificacion?: string; dia?: string; duracionPrevista?: number | null; entrenadores?: string; lugar?: string; bloques: Bloque[]; creada: number; modificada: number }
export interface Ajuste { clave: string; valor: unknown }

class StudioDB extends Dexie {
  tareas!: Table<Tarea, string>
  historial!: Table<Historial, number>
  sesiones!: Table<Sesion, string>
  ajustes!: Table<Ajuste, string>
  constructor() {
    super('session-studio')
    this.version(1).stores({
      tareas: 'id, seccion, estado, favorita, archivada, modificada',
      historial: '++id, tareaId, ts',
      sesiones: 'id, fecha, modificada',
      ajustes: 'clave',
    })
  }
}
export const db = new StudioDB()

export const uid = () => crypto.randomUUID()
export const nuevaTarea = (p: Partial<Tarea> = {}): Tarea => ({
  id: uid(), nombre: '', descripcion: '', objetivos: '', observaciones: '', seccion: '', espacio: '', duracionMin: null, jugadores: '', material: '',
  reglas: '', consignas: '', correcciones: '', variables: '', progresiones: '', regresiones: '', indicadores: '', grafico: null, etiquetas: [],
  favorita: false, archivada: false, origen: 'manual', estado: 'manual', camposFaltantes: [], relaciones: [], creada: Date.now(), modificada: Date.now(), ...p,
})

export async function guardarTarea(t: Tarea, motivo: string) {
  const prev = await db.tareas.get(t.id)
  if (prev) await db.historial.add({ tareaId: t.id, ts: Date.now(), motivo, snapshot: prev })
  await db.tareas.put({ ...t, modificada: Date.now() })
}

/** Cambia varias tareas a la vez, con historial. Devuelve la función que lo deshace. */
export async function cambiarLote(ids: string[], fn: (t: Tarea) => Partial<Tarea>, motivo: string): Promise<() => Promise<void>> {
  const ts = Date.now()
  const { prev, hist } = await db.transaction('rw', db.tareas, db.historial, async () => {
    const prev = (await db.tareas.bulkGet(ids)).filter((t): t is Tarea => !!t)
    const hist = (await db.historial.bulkAdd(prev.map(t => ({ tareaId: t.id, ts, motivo, snapshot: t })), { allKeys: true })) as number[]
    await db.tareas.bulkPut(prev.map(t => ({ ...t, ...fn(t), modificada: ts })))
    return { prev, hist }
  })
  return () => db.transaction('rw', db.tareas, db.historial, async () => { await db.tareas.bulkPut(prev); await db.historial.bulkDelete(hist) })
}

// Separa "Objetivos:" / "Observaciones:" que la plantilla trae dentro del mismo texto (no inventa nada: solo reubica texto original).
function partir(desc: string) {
  const grab = (re: RegExp) => { const m = desc.match(re); if (m) desc = desc.replace(m[0], ''); return m ? m[1].trim() : '' }
  const objetivos = grab(/^Objetivos?:\s*([\s\S]*?)(?=\n(?:Observaciones?:)|$)/im)
  const observaciones = grab(/^Observaciones?:\s*([\s\S]*?)$/im)
  return { objetivos, observaciones, descripcion: desc.replace(/\n{3,}/g, '\n\n').trim() }
}
/** Subir al regenerar biblioteca.json: los dispositivos que ya la tienen se actualizan al abrir. */
export const VERSION_BIBLIOTECA = 7
/** Importa biblioteca.json: añade lo nuevo y corrige lo que el usuario no ha tocado. Nunca pisa ediciones suyas. */
export async function importarBiblioteca(): Promise<{ nuevas: number; total: number }> {
  const raw: any[] = await (await fetch('./data/biblioteca.json')).json()
  const actuales = new Map((await db.tareas.toArray()).map(t => [t.id, t]))
  const borradas = await leerBorradas()
  const propias = [...actuales.values()].filter(t => t.origen !== 'importada')
  const nuevas: Tarea[] = [], cambiadas: Tarea[] = []
  for (const r of raw) {
    const datos = datosImportados(r), t = actuales.get(r.id)
    if (!t) { if (!borradas[r.id] && !propias.some(p => mismaTarea(p, r))) nuevas.push(nuevaTarea({ id: r.id, ...datos })); continue }
    const c = actualizada(t, datos)
    if (c) cambiadas.push(c)
  }
  // Diapositivas que ahora se leen con otro título: se retira la copia vieja sin dibujo y sin tocar.
  const ids = new Set(raw.map(r => r.id))
  const viejas = [...actuales.values()].filter(t => !ids.has(t.id) && t.origen === 'importada' && t.modificada === t.creada && !t.grafico && t.procedencia?.ruta.endsWith('.pptx')).map(t => t.id)
  await db.transaction('rw', db.tareas, async () => { await db.tareas.bulkDelete(viejas); await db.tareas.bulkPut(cambiadas); await db.tareas.bulkAdd(nuevas) })
  // Las sesiones guardan copia de cada tarea: se completa el dibujo que les faltaba.
  const dibujo = new Map(raw.filter(r => r.grafico).map(r => [r.id, datosImportados(r).grafico!]))
  await db.sesiones.toCollection().modify(ses => { for (const b of ses.bloques) for (const x of b.tareas) if (!x.snapshot.grafico && !x.snapshot.campograma && x.tareaId && dibujo.has(x.tareaId)) x.snapshot.grafico = dibujo.get(x.tareaId)! })
  const piezas = new Map(raw.filter(r => r.campograma).map(r => [r.id, r.campograma]))
  await db.sesiones.toCollection().modify(ses => { for (const b of ses.bloques) for (const x of b.tareas) if (!x.snapshot.campograma && x.tareaId && piezas.has(x.tareaId) && x.snapshot.grafico?.startsWith('./img-tareas/')) x.snapshot.campograma = piezas.get(x.tareaId) })
  await db.ajustes.put({ clave: 'biblioteca', valor: VERSION_BIBLIOTECA })
  return { nuevas: nuevas.length, total: raw.length }
}
/** La tarea ya se dio de alta a mano o con «Pegar JSON»: mismo nombre y mismo comienzo del texto. */
export function mismaTarea(t: Tarea, r: { nombre_original: string; descripcion: string }) {
  const n = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim(), d = n(t.descripcion).slice(0, 60)
  return !!d && n(t.nombre) === n(r.nombre_original) && n(r.descripcion).startsWith(d)
}
function datosImportados(r: any): Partial<Tarea> {
  return {
    nombre: r.nombre_original || '', ...partir(r.descripcion || ''), seccion: r.seccion || '', espacio: r.espacio || '', duracionMin: r.duracion_min ?? null,
    jugadores: r.jugadores_texto || '', grafico: r.grafico ? './img-tareas/' + r.grafico.replace('img/', '') : null,
    ...(r.campograma ? { campograma: r.campograma } : {}),
    ...(r.extra ?? {}),
    origen: 'importada', estado: r.estado, camposFaltantes: r.campos_faltantes || [], relaciones: r.relaciones || [],
    procedencia: { ruta: r.procedencia.ruta, pagina: r.procedencia.pagina, sesionNum: r.procedencia['sesion_nº'], fecha: r.procedencia.fecha, extraida: r.procedencia.extraida },
  }
}
/** Tarea ya guardada con los datos corregidos, o null si no hay que tocarla. */
export function actualizada(t: Tarea, datos: Partial<Tarea>): Tarea | null {
  if (t.origen !== 'importada') return null
  if (t.modificada === t.creada) return { ...t, ...datos }
  // Editada: solo se repone el dibujo importado y la sección que faltaba.
  const grafico = !t.campograma && (!t.grafico || t.grafico.startsWith('./img-tareas/')) ? datos.grafico ?? t.grafico : t.grafico
  const seccion = t.seccion || datos.seccion || ''
  // Las piezas solo se añaden si sigue con el dibujo importado.
  const campograma = !t.campograma && grafico?.startsWith('./img-tareas/') ? datos.campograma : t.campograma
  return grafico === t.grafico && seccion === t.seccion && campograma === t.campograma ? null : { ...t, grafico, seccion, ...(campograma ? { campograma } : {}) }
}
export async function exportarTodo() {
  return { formato: 'session-studio-copia', version: 1, fecha: new Date().toISOString(), tareas: await db.tareas.toArray(), sesiones: await db.sesiones.toArray(), historial: await db.historial.toArray(), borradas: await leerBorradas(), plantel: await leerPlantel(), objetivos: await leerObjetivos() }
}

/** Registro de eliminaciones (id → cuándo), para que al juntar dos dispositivos lo borrado no reaparezca. */
export const leerBorradas = async () => ((await db.ajustes.get('borradas'))?.valor ?? {}) as Record<string, number>
export const leerPlantel = async () => ((await db.ajustes.get('plantel'))?.valor ?? []) as Jugador[]
export const leerObjetivos = async () => ((await db.ajustes.get('objetivos'))?.valor ?? {}) as Objetivos
export async function marcarBorrada(id: string, borrada = true) {
  const m = await leerBorradas()
  if (borrada) m[id] = Date.now(); else delete m[id]
  await db.ajustes.put({ clave: 'borradas', valor: m })
}

export const bloquesIniciales = (): Bloque[] => ['Calentamiento', 'Parte principal', 'Vuelta a la calma'].map(n => ({ uid: uid(), nombre: n, objetivo: '', duracionMin: null, observaciones: '', tareas: [] }))
export const nuevaSesion = (): Sesion => ({ id: uid(), nombre: 'Nueva sesión', fecha: hoyISO(), equipo: '', categoria: '', temporada: '', microciclo: '', jugadores: null, objetivoPrincipal: '', observaciones: '', dia: '', duracionPrevista: null, entrenadores: '', lugar: '', bloques: bloquesIniciales(), creada: Date.now(), modificada: Date.now() })
export const tareaEnSesion = (t: Tarea): SesionTarea => ({ uid: uid(), tareaId: t.id, snapshot: structuredClone(t), duracionMin: t.duracionMin, adaptacion: '', tipo: 'biblioteca' })

/** Valida y normaliza una copia de seguridad antes de restaurarla (evita que un JSON dañado rompa la app). */
export function validarCopia(d: any): { tareas: Tarea[]; sesiones: Sesion[]; historial: Historial[]; borradas: Record<string, number>; plantel: Jugador[]; objetivos: Objetivos; descartadas: number } {
  if (!d || d.formato !== 'session-studio-copia' || !Array.isArray(d.tareas) || !Array.isArray(d.sesiones)) throw new Error('No es una copia válida de Session Studio')
  let descartadas = 0
  const tareas = d.tareas.filter((t: any) => (typeof t?.id === 'string' && t.id) ? true : (descartadas++, false)).map((t: any) => nuevaTarea({ ...t, etiquetas: Array.isArray(t.etiquetas) ? t.etiquetas.map(String) : [], temas: Array.isArray(t.temas) ? t.temas.map(String) : undefined, colecciones: Array.isArray(t.colecciones) ? t.colecciones.map(String) : undefined, video: typeof t.video === 'string' ? t.video : undefined, camposFaltantes: Array.isArray(t.camposFaltantes) ? t.camposFaltantes : [], relaciones: Array.isArray(t.relaciones) ? t.relaciones : [] }))
  const sesiones = d.sesiones.filter((s: any) => (typeof s?.id === 'string' && Array.isArray(s.bloques)) ? true : (descartadas++, false)).map((s: any) => ({ ...nuevaSesion(), ...s, rpe: Number.isInteger(s.rpe) && s.rpe >= 1 && s.rpe <= 10 ? s.rpe : undefined, asistencia: Array.isArray(s.asistencia) ? s.asistencia : undefined, equipos: Array.isArray(s.equipos) && s.equipos.every(Array.isArray) ? s.equipos : undefined, bloques: s.bloques.map((b: any) => ({ uid: b?.uid ?? uid(), nombre: String(b?.nombre ?? ''), objetivo: String(b?.objetivo ?? ''), duracionMin: Number.isFinite(b?.duracionMin) ? b.duracionMin : null, pausaMin: Number.isFinite(b?.pausaMin) ? b.pausaMin : null, ...(Number.isFinite(b?.pausaSegReales) ? { pausaSegReales: b.pausaSegReales } : {}), observaciones: String(b?.observaciones ?? ''), tareas: (Array.isArray(b?.tareas) ? b.tareas : []).filter((t: any) => t?.snapshot && typeof t.snapshot.id === 'string').map((t: any) => ({ ...t, series: validarSeries(t.series), snapshot: nuevaTarea(t.snapshot), uid: t.uid ?? uid(), adaptacion: String(t.adaptacion ?? '') })) })) }))
  const historial = (Array.isArray(d.historial) ? d.historial : []).filter((h: any) => typeof h?.tareaId === 'string' && h?.snapshot?.id).map(({ id: _omit, ...h }: any) => h)
  const borradas = Object.fromEntries(Object.entries(d.borradas && typeof d.borradas === 'object' ? d.borradas : {}).filter(([, v]) => Number.isFinite(v))) as Record<string, number>
  const plantel = (Array.isArray(d.plantel) ? d.plantel : []).filter((j: any) => typeof j?.id === 'string' && typeof j?.nombre === 'string').map((j: any): Jugador => ({ id: j.id, nombre: j.nombre, portero: !!j.portero }))
  const objetivos: Objetivos = Object.fromEntries(Object.entries(d.objetivos && typeof d.objetivos === 'object' ? d.objetivos : {}).filter(([, o]: [string, any]) => Number.isFinite(o?.ts) && o.temas && typeof o.temas === 'object')
    .map(([k, o]: [string, any]) => [k, { ts: o.ts, temas: Object.fromEntries(Object.entries(o.temas).filter(([, m]) => Number.isFinite(m))) as Record<string, number> }]))
  return { tareas, sesiones, historial, borradas, plantel, objetivos, descartadas }
}

/** Añade la tarea a una sesión ('nueva' crea una). La sección decide el bloque; si no encaja, parte principal o el primero. */
export async function anadirASesion(t: Tarea, sid: string, crear: () => Sesion = nuevaSesion) {
  const previa = sid === 'nueva' ? undefined : await db.sesiones.get(sid)
  const s = previa ? structuredClone(previa) : crear()
  const busca = (n: string) => s.bloques.find(b => b.nombre.toLowerCase() === n.toLowerCase())
  let b = busca(t.seccion) ?? busca('parte principal') ?? s.bloques[0]
  if (!b) { b = { uid: uid(), nombre: 'Parte principal', objetivo: '', duracionMin: null, observaciones: '', tareas: [] }; s.bloques.push(b) }
  b.tareas.push(tareaEnSesion(t)); s.modificada = Date.now()
  await db.sesiones.put(s)
  return { mensaje: `Añadida a «${s.nombre || 'sin nombre'}» (${b.nombre})`, deshacer: () => (previa ? db.sesiones.put(previa) : db.sesiones.delete(s.id)) }
}
