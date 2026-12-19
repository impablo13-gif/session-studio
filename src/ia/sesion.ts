import { generarJSON, IAError } from './gemini'
import { candidatos } from '../search'
import { nuevaSesion, nuevaTarea, tareaEnSesion, uid, type Bloque, type Sesion, type SesionTarea, type Tarea } from '../db'

export const VERSION_SESION = { plan: 'sesion-plan.v1', elegir: 'sesion-elegir.v1' }
export interface ParamsSesion { texto: string; equipo?: string; categoria?: string; temporada?: string; jugadores?: string; duracion?: string; dia?: string; contexto?: string; exigencia?: string; limitaciones?: string; material?: string }
export interface Hueco { rol: string; consulta: string; seccion: string; duracion: number }
export interface Plan { objetivo_principal: string; contenidos: string[]; progresion: string; observaciones: string; bloques: { nombre: string; objetivo: string; duracion_min: number; huecos: Hueco[] }[] }
export interface Decision { hueco: number; tipo: 'biblioteca' | 'adaptada' | 'nueva'; tarea_id: string | null; duracion_min: number; justificacion: string; adaptacion?: string; tarea_nueva?: any }
export interface Resultado { sesion: Sesion; plan: Plan; huecos: { bi: number; hi: number; h: Hueco }[]; avisos: string[] }

const SIST_PLAN = `ROL: entrenador de fútbol sala que diseña una sesión completa y coherente para un equipo real.
TAREA: interpreta la petición, fija el objetivo principal y los contenidos, diseña una PROGRESIÓN lógica (de lo simple/analítico a lo complejo/representativo, adaptada al contexto competitivo) y divide la sesión en bloques con huecos de tarea.
REGLAS: respeta la duración total pedida (la suma de huecos debe aproximarse a ella). Cada hueco describe qué debe aportar la tarea ("rol") y 2-5 palabras clave ("consulta") para buscarla en la biblioteca del club (usa vocabulario futsal: rondo, 3 vs 3, pívot, salida de presión, 4 vs 3, finalización, ABP…). "seccion" solo puede ser CALENTAMIENTO, PARTE PRINCIPAL o VUELTA A LA CALMA. No inventes datos que no se deduzcan; lo dudoso va en "observaciones".
SALIDA: SOLO JSON: {"objetivo_principal":string,"contenidos":string[],"progresion":string,"observaciones":string,"bloques":[{"nombre":string,"objetivo":string,"duracion_min":number,"huecos":[{"rol":string,"consulta":string,"seccion":string,"duracion_min":number}]}]}`
const SIST_ELEGIR = `ROL: entrenador de fútbol sala que completa una sesión eligiendo tareas.
Para CADA hueco recibes candidatos de la biblioteca del club. Reglas: 1) Prefiere SIEMPRE una tarea de la biblioteca ("tipo":"biblioteca"). 2) Si encaja con matices, "adaptada" y explica en "adaptacion" el cambio concreto (reglas, espacio, número). 3) Solo si NINGÚN candidato sirve, "nueva": crea una tarea realista en lenguaje de entrenador y explica por qué no valía ninguno. 4) No repitas tareas. 5) "tarea_id" debe ser exactamente uno de los ids candidatos del hueco. 6) "justificacion": 1-2 frases ligando la tarea con el objetivo y la progresión. No uses puntuaciones numéricas.
SALIDA: SOLO JSON: {"decisiones":[{"hueco":number,"tipo":"biblioteca"|"adaptada"|"nueva","tarea_id":string|null,"duracion_min":number,"justificacion":string,"adaptacion":string,"tarea_nueva":null|{"nombre":string,"objetivos":string,"espacio":string,"jugadores":string,"material":string,"descripcion":string,"reglas":string[],"consignas":string[],"variables":string[],"progresiones":string[],"regresiones":string[]}}]}`

const ctx = (p: ParamsSesion) => Object.entries({ Petición: p.texto, Equipo: p.equipo, Categoría: p.categoria, Jugadores: p.jugadores, 'Duración total (min)': p.duracion, 'Día de entrenamiento': p.dia, 'Contexto competitivo': p.contexto, Exigencia: p.exigencia, Limitaciones: p.limitaciones, 'Material disponible': p.material }).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n')

export function validarPlan(r: any): string[] {
  const e: string[] = []
  if (!r?.objetivo_principal) e.push('falta objetivo_principal')
  if (!Array.isArray(r?.bloques) || !r.bloques.length) e.push('faltan bloques')
  else r.bloques.forEach((b: any, i: number) => { if (!Array.isArray(b.huecos) || !b.huecos.length) e.push(`el bloque ${i + 1} no tiene huecos`); (b.huecos ?? []).forEach((h: any, j: number) => { if (!h.consulta || !(+h.duracion_min > 0)) e.push(`hueco ${i + 1}.${j + 1} sin consulta o duración`) }) })
  return e
}
export function validarDecisiones(r: any, cands: Map<number, Tarea[]>): string[] {
  const e: string[] = []; const d: any[] = r?.decisiones
  if (!Array.isArray(d)) return ['falta "decisiones"']
  for (const idx of cands.keys()) {
    const x = d.find(y => +y.hueco === idx); if (!x) { e.push(`falta decisión para el hueco ${idx}`); continue }
    if (!(+x.duracion_min > 0)) e.push(`hueco ${idx}: duración no válida`)
    if (x.tipo === 'nueva') { if (!x.tarea_nueva?.nombre || !x.tarea_nueva?.descripcion) e.push(`hueco ${idx}: tarea nueva incompleta`) }
    else if (!(cands.get(idx) ?? []).some(t => t.id === x.tarea_id)) e.push(`hueco ${idx}: tarea_id no está entre los candidatos`)
  }
  return e
}
const lista = (a: unknown) => (Array.isArray(a) ? a.map(x => '- ' + String(x).trim()).join('\n') : '')

export async function elegir(p: ParamsSesion, plan: Plan, items: { idx: number; h: Hueco }[], todas: Tarea[], excluir: Set<string>): Promise<{ decs: Decision[]; cands: Map<number, Tarea[]> }> {
  const cands = new Map<number, Tarea[]>(); const usados = new Set(excluir)
  for (const { idx, h } of items) { const c = candidatos(todas, h.consulta, h.seccion, usados, 5); cands.set(idx, c); c.slice(0, 2).forEach(t => usados.add(t.id)) } // evita que dos huecos compitan por lo mismo
  const user = `${ctx(p)}\n\nOBJETIVO: ${plan.objetivo_principal}\nPROGRESIÓN: ${plan.progresion}\n\nHUECOS:\n` + items.map(({ idx, h }) => `## hueco ${idx} · ${h.seccion} · ${h.duracion} min · rol: ${h.rol}\nCandidatos:\n` + (cands.get(idx)!.map(t => `- id=${t.id} | ${t.nombre || '(sin nombre)'} | ${t.espacio} | ${t.duracionMin ?? '?'}min | objetivos: ${t.objetivos.slice(0, 160)} | ${t.descripcion.replace(/\s+/g, ' ').slice(0, 220)}`).join('\n') || '(ningún candidato: crea una tarea nueva)')).join('\n\n')
  let r = await generarJSON(SIST_ELEGIR, user, 0.5); let errs = validarDecisiones(r, cands)
  if (errs.length) { r = await generarJSON(SIST_ELEGIR, user + `\n\nTu respuesta anterior tenía estos problemas: ${errs.join('; ')}. Corrígelos y devuelve el JSON completo.`, 0.3); errs = validarDecisiones(r, cands) }
  if (errs.length) throw new IAError('La IA no completó la selección de tareas: ' + errs.join('; '), 'respuesta')
  return { decs: r.decisiones, cands }
}
export function tareaDeDecision(d: Decision, cands: Tarea[]): SesionTarea {
  if (d.tipo === 'nueva') {
    const n = d.tarea_nueva; const t = nuevaTarea({ nombre: n.nombre, objetivos: n.objetivos ?? '', espacio: n.espacio ?? '', jugadores: n.jugadores ?? '', material: n.material ?? '', descripcion: n.descripcion, reglas: lista(n.reglas), consignas: lista(n.consignas), variables: lista(n.variables), progresiones: lista(n.progresiones), regresiones: lista(n.regresiones), duracionMin: Math.round(+d.duracion_min), origen: 'ia', estado: 'pendiente_revision', etiquetas: ['IA'] })
    return { uid: uid(), tareaId: null, snapshot: t, duracionMin: Math.round(+d.duracion_min), adaptacion: '', tipo: 'generada', justificacion: d.justificacion }
  }
  const orig = cands.find(t => t.id === d.tarea_id)!; const st = tareaEnSesion(orig)
  return { ...st, duracionMin: Math.round(+d.duracion_min), adaptacion: d.tipo === 'adaptada' ? (d.adaptacion ?? '').trim() : '', tipo: d.tipo === 'adaptada' && (d.adaptacion ?? '').trim() ? 'adaptada' : 'biblioteca', justificacion: d.justificacion }
}

const resumenPrevias = (previas: Sesion[]) => previas.length ? '\nSESIONES RECIENTES DEL EQUIPO (da continuidad y evita repetir lo mismo):\n' + previas.slice(0, 3).map(s => `- ${s.fecha}${s.dia ? ' (' + s.dia + ')' : ''}: ${s.objetivoPrincipal || s.nombre} · tareas: ${s.bloques.flatMap(b => b.tareas.map(t => t.snapshot.nombre || '?')).slice(0, 6).join('; ')}`).join('\n') : ''
export async function generarSesion(p: ParamsSesion, todas: Tarea[], previas: Sesion[] = []): Promise<Resultado> {
  const resumen = `Biblioteca disponible: ${todas.filter(t => !t.archivada && t.estado !== 'duplicada').length} tareas.` + resumenPrevias(previas)
  let plan = await generarJSON(SIST_PLAN, `${ctx(p)}\n${resumen}`, 0.7); let errs = validarPlan(plan)
  if (errs.length) { plan = await generarJSON(SIST_PLAN, `${ctx(p)}\n\nTu respuesta anterior tenía estos problemas: ${errs.join('; ')}. Corrígelos.`, 0.4); errs = validarPlan(plan) }
  if (errs.length) throw new IAError('La IA no devolvió un plan válido: ' + errs.join('; '), 'respuesta')
  const pl = plan as Plan; const huecos = pl.bloques.flatMap((b, bi) => b.huecos.map((h, hi) => ({ bi, hi, h: { ...h, duracion: Math.round(+(h as any).duracion_min) } })))
  const { decs, cands } = await elegir(p, pl, huecos.map((x, idx) => ({ idx, h: x.h })), todas, new Set())
  const s = nuevaSesion(); s.nombre = pl.objetivo_principal.slice(0, 70); s.origen = 'ia'; s.objetivoPrincipal = pl.objetivo_principal; s.justificacion = pl.progresion; s.observaciones = pl.observaciones ?? ''
  s.equipo = p.equipo ?? ''; s.categoria = p.categoria ?? ''; s.temporada = p.temporada ?? ''; s.dia = p.dia ?? ''; s.duracionPrevista = +(p.duracion ?? '') || null; s.jugadores = +(p.jugadores ?? '') || null
  s.bloques = pl.bloques.map((b, bi): Bloque => ({ uid: uid(), nombre: b.nombre, objetivo: b.objetivo, duracionMin: Math.round(+b.duracion_min) || null, observaciones: '',
    tareas: huecos.map((x, idx) => ({ x, idx })).filter(o => o.x.bi === bi).map(o => tareaDeDecision(decs.find(d => +d.hueco === o.idx)!, cands.get(o.idx)!)) }))
  return { sesion: s, plan: pl, huecos, avisos: comprobar(s, p) }
}
/** Comprobaciones locales (no son una puntuación): duración, bloques vacíos, tareas repetidas. */
export function comprobar(s: Sesion, p: ParamsSesion): string[] {
  const a: string[] = []; const tot = s.bloques.reduce((x, b) => x + b.tareas.reduce((y, t) => y + (t.duracionMin ?? 0), 0), 0); const obj = +(p.duracion ?? '')
  if (obj && Math.abs(tot - obj) > 5) a.push(`La suma de tareas es ${tot} min y pediste ${obj} min: ajusta tiempos.`)
  s.bloques.forEach(b => { if (!b.tareas.length) a.push(`El bloque «${b.nombre}» está vacío.`) })
  const ids = s.bloques.flatMap(b => b.tareas.map(t => t.tareaId)).filter(Boolean); if (new Set(ids).size < ids.length) a.push('Hay tareas repetidas en la sesión.')
  const g = s.bloques.flatMap(b => b.tareas).filter(t => t.tipo === 'generada').length; if (g) a.push(`${g} tarea(s) generadas desde cero: no existen en tu biblioteca, revísalas.`)
  return a
}
