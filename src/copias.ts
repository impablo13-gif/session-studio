// Copias de sesiones: lo que pasó el día original (notas, valoraciones, balance) no viaja a la copia.
import { sumarDias } from './plan'
import { uid, type Sesion, type SesionTarea } from './db'

const sinResultado = (t: SesionTarea): SesionTarea => { const c = { ...structuredClone(t), uid: uid() }; delete c.valoracion; delete c.nota; delete c.segReales; return c }
export const duplicarTarea = sinResultado

/** Sesión nueva a partir de otra. `conservar` (al importar un archivo) mantiene notas, valoraciones y balance. */
export function copiarSesion(s: Sesion, p: Partial<Sesion> = {}, conservar = false): Sesion {
  const c: Sesion = { ...structuredClone(s), id: uid(), creada: Date.now(), modificada: Date.now() }
  c.bloques = c.bloques.map(b => ({ ...b, uid: uid(), tareas: b.tareas.map(t => (conservar ? { ...t, uid: uid() } : sinResultado(t))) }))
  if (!conservar) { delete c.balance; delete c.rpe; delete c.asistencia; delete c.equipos; for (const b of c.bloques) delete b.pausaSegReales }
  return { ...c, ...p }
}

/** Copia las sesiones a otra semana conservando el día. `desde` y `hasta` son los lunes. */
export function copiarSemana(ss: Sesion[], desde: string, hasta: string): Sesion[] {
  const dias = Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5)
  return ss.map(s => copiarSesion(s, { fecha: sumarDias(s.fecha, dias) }))
}
