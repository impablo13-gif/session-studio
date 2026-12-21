import Dexie, { type Table } from 'dexie'

export type Estado = 'extraida_completa' | 'extraida_parcialmente' | 'duplicada' | 'pendiente_revision' | 'revisada' | 'manual'
export interface Tarea {
  id: string
  nombre: string
  descripcion: string
  objetivos: string
  observaciones: string
  seccion: string            // CALENTAMIENTO | PARTE PRINCIPAL | VUELTA A LA CALMA | ''
  espacio: string
  duracionMin: number | null
  jugadores: string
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
export interface SesionTarea { valoracion?: Valoracion; nota?: string; uid: string; tareaId: string | null; snapshot: Tarea; duracionMin: number | null; adaptacion: string; tipo: 'biblioteca' | 'adaptada' | 'generada'; justificacion?: string }
export interface Bloque { pausaMin?: number | null; uid: string; nombre: string; objetivo: string; duracionMin: number | null; observaciones: string; tareas: SesionTarea[] }
export interface Sesion { horaInicio?: string; porteros?: number | null; intensidad?: string; balance?: string; id: string; nombre: string; fecha: string; equipo: string; categoria: string; temporada: string; microciclo: string; jugadores: number | null; objetivoPrincipal: string; observaciones: string; origen?: 'manual' | 'ia'; plantilla?: boolean; justificacion?: string; dia?: string; duracionPrevista?: number | null; entrenadores?: string; lugar?: string; bloques: Bloque[]; creada: number; modificada: number }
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

// Separa "Objetivos:" / "Observaciones:" que la plantilla trae dentro del mismo texto (no inventa nada: solo reubica texto original).
function partir(desc: string) {
  const grab = (re: RegExp) => { const m = desc.match(re); if (m) desc = desc.replace(m[0], ''); return m ? m[1].trim() : '' }
  const objetivos = grab(/^Objetivos?:\s*([\s\S]*?)(?=\n(?:Observaciones?:)|$)/im)
  const observaciones = grab(/^Observaciones?:\s*([\s\S]*?)$/im)
  return { objetivos, observaciones, descripcion: desc.replace(/\n{3,}/g, '\n\n').trim() }
}
/** Importa biblioteca.json. Solo AÑADE ids nuevos: nunca pisa ediciones del usuario. */
export async function importarBiblioteca(): Promise<{ nuevas: number; total: number }> {
  const raw: any[] = await (await fetch('./data/biblioteca.json')).json()
  const have = new Set(await db.tareas.toCollection().primaryKeys())
  const nuevas = raw.filter(r => !have.has(r.id)).map((r): Tarea => {
    const p = partir(r.descripcion || '')
    return nuevaTarea({
      id: r.id, nombre: r.nombre_original || '', ...p, seccion: r.seccion || '', espacio: r.espacio || '', duracionMin: r.duracion_min ?? null,
      jugadores: r.jugadores_texto || '', grafico: r.grafico ? './img-tareas/' + r.grafico.replace('img/', '') : null,
      origen: 'importada', estado: r.estado, camposFaltantes: r.campos_faltantes || [], relaciones: r.relaciones || [],
      procedencia: { ruta: r.procedencia.ruta, pagina: r.procedencia.pagina, sesionNum: r.procedencia['sesion_nº'], fecha: r.procedencia.fecha, extraida: r.procedencia.extraida },
    })
  })
  // Esquemas retirados de la biblioteca (no eran campogramas): se quitan solo si la tarea sigue con la imagen original.
  for (const r of raw) if (!r.grafico && have.has(r.id)) { const t = await db.tareas.get(r.id); if (t?.grafico === './img-tareas/' + r.id + '.png') await db.tareas.update(r.id, { grafico: null }) }
  await db.tareas.bulkAdd(nuevas)
  return { nuevas: nuevas.length, total: raw.length }
}
export async function exportarTodo() {
  return { formato: 'session-studio-copia', version: 1, fecha: new Date().toISOString(), tareas: await db.tareas.toArray(), sesiones: await db.sesiones.toArray(), historial: await db.historial.toArray(), borradas: await leerBorradas() }
}

/** Registro de eliminaciones (id → cuándo), para que al juntar dos dispositivos lo borrado no reaparezca. */
export const leerBorradas = async () => ((await db.ajustes.get('borradas'))?.valor ?? {}) as Record<string, number>
export async function marcarBorrada(id: string, borrada = true) {
  const m = await leerBorradas()
  if (borrada) m[id] = Date.now(); else delete m[id]
  await db.ajustes.put({ clave: 'borradas', valor: m })
}

export const bloquesIniciales = (): Bloque[] => ['Calentamiento', 'Parte principal', 'Vuelta a la calma'].map(n => ({ uid: uid(), nombre: n, objetivo: '', duracionMin: null, observaciones: '', tareas: [] }))
export const nuevaSesion = (): Sesion => ({ id: uid(), nombre: 'Nueva sesión', fecha: new Date().toISOString().slice(0, 10), equipo: '', categoria: '', temporada: '', microciclo: '', jugadores: null, objetivoPrincipal: '', observaciones: '', dia: '', duracionPrevista: null, entrenadores: '', lugar: '', bloques: bloquesIniciales(), creada: Date.now(), modificada: Date.now() })
export const tareaEnSesion = (t: Tarea): SesionTarea => ({ uid: uid(), tareaId: t.id, snapshot: structuredClone(t), duracionMin: t.duracionMin, adaptacion: '', tipo: 'biblioteca' })

/** Valida y normaliza una copia de seguridad antes de restaurarla (evita que un JSON dañado rompa la app). */
export function validarCopia(d: any): { tareas: Tarea[]; sesiones: Sesion[]; historial: Historial[]; borradas: Record<string, number>; descartadas: number } {
  if (!d || d.formato !== 'session-studio-copia' || !Array.isArray(d.tareas) || !Array.isArray(d.sesiones)) throw new Error('No es una copia válida de Session Studio')
  let descartadas = 0
  const tareas = d.tareas.filter((t: any) => (typeof t?.id === 'string' && t.id) ? true : (descartadas++, false)).map((t: any) => nuevaTarea({ ...t, etiquetas: Array.isArray(t.etiquetas) ? t.etiquetas.map(String) : [], temas: Array.isArray(t.temas) ? t.temas.map(String) : undefined, camposFaltantes: Array.isArray(t.camposFaltantes) ? t.camposFaltantes : [], relaciones: Array.isArray(t.relaciones) ? t.relaciones : [] }))
  const sesiones = d.sesiones.filter((s: any) => (typeof s?.id === 'string' && Array.isArray(s.bloques)) ? true : (descartadas++, false)).map((s: any) => ({ ...nuevaSesion(), ...s, bloques: s.bloques.map((b: any) => ({ uid: b?.uid ?? uid(), nombre: String(b?.nombre ?? ''), objetivo: String(b?.objetivo ?? ''), duracionMin: Number.isFinite(b?.duracionMin) ? b.duracionMin : null, observaciones: String(b?.observaciones ?? ''), tareas: (Array.isArray(b?.tareas) ? b.tareas : []).filter((t: any) => t?.snapshot && typeof t.snapshot.id === 'string').map((t: any) => ({ ...t, snapshot: nuevaTarea(t.snapshot), uid: t.uid ?? uid(), adaptacion: String(t.adaptacion ?? '') })) })) }))
  const historial = (Array.isArray(d.historial) ? d.historial : []).filter((h: any) => typeof h?.tareaId === 'string' && h?.snapshot?.id).map(({ id: _omit, ...h }: any) => h)
  const borradas = Object.fromEntries(Object.entries(d.borradas && typeof d.borradas === 'object' ? d.borradas : {}).filter(([, v]) => Number.isFinite(v))) as Record<string, number>
  return { tareas, sesiones, historial, borradas, descartadas }
}
