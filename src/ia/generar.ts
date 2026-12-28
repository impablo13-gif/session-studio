import { generarJSON, IAError, type Imagen } from './gemini'
import { SISTEMA_ESQUEMA, SISTEMA_TAREA } from './prompts'
import { sanitizeDiagramResult } from '../campograma/diagramModel.js'
import { buscar, sinFiltros } from '../search'
import type { Tarea } from '../db'

export interface Parametros { objetivo?: string; jugadores?: string; porteros?: string; espacio?: string; duracion?: string; material?: string; categoria?: string; complejidad?: string; tipo?: string; restricciones?: string }
export interface Borrador { tarea: Partial<Tarea> & { nombre: string }; campograma: any; supuestos: string[]; fuentes: { id: string; nombre: string }[]; version: string }

const lista = (a: unknown) => (Array.isArray(a) ? a.map(x => String(x).trim()).filter(Boolean).map(x => '- ' + x).join('\n') : typeof a === 'string' ? a : '')
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v))
/** Valida la estructura; devuelve errores legibles (vacío = correcto). */
export function validar(r: any): string[] {
  if (!r || typeof r !== 'object') return ['la respuesta no es un objeto']
  const e: string[] = []
  for (const k of ['nombre', 'objetivo_general', 'desarrollo', 'organizacion']) if (!str(r[k])) e.push(`falta "${k}"`)
  for (const k of ['reglas', 'consignas', 'progresiones', 'regresiones']) if (!Array.isArray(r[k]) || !r[k].length) e.push(`"${k}" debe ser una lista con al menos un elemento`)
  if (!r.campograma || typeof r.campograma !== 'object' || !Array.isArray(r.campograma.elements) || r.campograma.elements.length < 2) e.push('"campograma" debe incluir "elements" (mínimo 2)')
  return e
}
function aTarea(r: any, base: Tarea[], peticion: string): Borrador {
  const ids = new Set(base.map(t => t.id)); const fu = (Array.isArray(r.fuentes_biblioteca) ? r.fuentes_biblioteca : []).filter((i: string) => ids.has(i))
  return { version: 'tarea.v1', supuestos: Array.isArray(r.supuestos) ? r.supuestos.map(str) : [], campograma: sanitizeDiagramResult(r.campograma, str(r.nombre), peticion),
    fuentes: fu.map((id: string) => ({ id, nombre: base.find(t => t.id === id)?.nombre ?? '' })),
    tarea: { nombre: str(r.nombre), fundamentacion: str(r.fundamentacion), objetivos: [str(r.objetivo_general), lista(r.objetivos_especificos)].filter(Boolean).join('\n'), contenidos: lista(r.contenidos),
      descripcion: [str(r.organizacion), str(r.desarrollo)].filter(Boolean).join('\n\n'), jugadores: str(r.jugadores), espacio: str(r.espacio), material: str(r.material),
      duracionMin: Number.isFinite(+r.duracion_min) && +r.duracion_min > 0 ? Math.round(+r.duracion_min) : null,
      reglas: lista(r.reglas), consignas: lista(r.consignas), comportamientos: lista(r.comportamientos_esperados), correcciones: lista(r.intervenciones_entrenador),
      variables: lista(r.variables), progresiones: lista(r.progresiones), regresiones: lista(r.regresiones), indicadores: lista(r.indicadores_evaluacion) } }
}
const pedido = (texto: string, p: Parametros) => [texto && `PETICIÓN: ${texto}`, ...Object.entries(p).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n')

/** Recuperación selectiva: solo 3 tareas relevantes de la biblioteca como referencia (no se envía toda la base). */
export function ejemplos(todas: Tarea[], q: string) {
  return buscar(todas.filter(t => t.descripcion.length > 80), { ...sinFiltros, q: q.split(/\s+/).slice(0, 8).join(' ') }).slice(0, 3)
}
export async function generarTarea(texto: string, p: Parametros, todas: Tarea[], refinar?: { instruccion: string; actual: Borrador }, foto?: Imagen): Promise<Borrador> {
  const ex = ejemplos(todas, texto + ' ' + (p.objetivo ?? ''))
  const refs = ex.length ? '\n\nTAREAS DE EJEMPLO DE LA BIBLIOTECA DEL CLUB (referencia de estilo y vocabulario):\n' + ex.map(t => `[id: ${t.id}] ${t.nombre}\n${t.descripcion.slice(0, 700)}\nObjetivos: ${t.objetivos}`).join('\n---\n') : ''
  let user = (foto ? 'FOTO ADJUNTA: es una pizarra o folio con la tarea. Transcribe y estructura lo que se lee (dibujo, jugadores, reglas, tiempos). Lo que no se vea con claridad, no lo inventes: anótalo en "supuestos".\n' : '') + pedido(texto, p) + refs
  if (refinar) user = `TAREA ACTUAL (JSON resumido): ${JSON.stringify(refinar.actual.tarea).slice(0, 6000)}\n\nCAMBIO PEDIDO POR EL ENTRENADOR: ${refinar.instruccion}\nDevuelve la tarea COMPLETA modificada con el mismo formato.` + refs
  let r = await generarJSON(SISTEMA_TAREA, user, 0.8, foto)
  let errs = validar(r)
  if (errs.length) { r = await generarJSON(SISTEMA_TAREA, user + `\n\nTu respuesta anterior tenía estos problemas: ${errs.join('; ')}. Corrígelos y devuelve el JSON completo.`, 0.4, foto); errs = validar(r) }
  if (errs.length) throw new IAError('La IA no devolvió una tarea completa tras reintentar: ' + errs.join('; '), 'respuesta')
  return aTarea(r, todas, [texto, p.material, p.restricciones, refinar?.instruccion].filter(Boolean).join('\n'))
}
export async function generarEsquema(t: Partial<Tarea>) {
  const r = await generarJSON(SISTEMA_ESQUEMA, `Dibuja el campograma de esta tarea.\nTítulo: ${t.nombre}\nEspacio: ${t.espacio}\nJugadores: ${t.jugadores}\nDescripción:\n${t.descripcion}`, 0.4)
  const d = sanitizeDiagramResult(r, t.nombre, [t.descripcion, t.material].filter(Boolean).join('\n')); if (d.elements.length < 2) throw new IAError('El esquema generado está vacío.', 'respuesta'); return d
}
