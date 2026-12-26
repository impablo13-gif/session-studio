// Datos que se repiten en casi todas las sesiones (Ajustes). Solo rellenan huecos: nunca cambian lo ya escrito.
import { nuevaSesion, type Sesion } from './db'

export const HABITUALES = [['equipo', 'Equipo', 'text'], ['categoria', 'Categoría', 'text'], ['temporada', 'Temporada', 'text'], ['lugar', 'Lugar', 'text'], ['entrenadores', 'Entrenadores', 'text'], ['horaInicio', 'Hora de inicio', 'time'], ['jugadores', 'Jugadores', 'number'], ['porteros', 'Porteros', 'number'], ['duracionPrevista', 'Duración (min)', 'number']] as const
export type Habituales = Partial<Pick<Sesion, (typeof HABITUALES)[number][0]>>
export const leerHabituales = (): Habituales => { try { return JSON.parse(localStorage.getItem('ss.habituales') || '{}') } catch { return {} } }
export const guardarHabituales = (h: Habituales) => localStorage.setItem('ss.habituales', JSON.stringify(h))

/** De un partido solo se rellena lo que no depende del entrenamiento. */
const DE_PARTIDO = ['equipo', 'categoria', 'temporada', 'entrenadores']
export function conHabituales(s: Sesion = nuevaSesion(), h: Habituales = leerHabituales()): Sesion {
  const c: any = { ...s }
  for (const [k] of HABITUALES) if ((c[k] == null || c[k] === '') && h[k] != null && h[k] !== '' && (s.intensidad !== 'partido' || DE_PARTIDO.includes(k))) c[k] = h[k]
  return c
}
