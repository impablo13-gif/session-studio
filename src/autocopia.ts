// Copia automática a una carpeta elegida por el usuario (File System Access API: Chrome/Edge). Sin nube.
import { db, exportarTodo, leerBorradas } from './db'
import { selloTarea } from './juntar'
import { hoyISO } from './fecha'
import { descargar } from './exportar'

const CLAVE = 'carpetaCopia'
let sucio = false, iniciada = false
export const soportada = () => 'showDirectoryPicker' in window
const getH = async () => (await db.ajustes.get(CLAVE))?.valor as FileSystemDirectoryHandle | undefined

export async function elegirCarpeta() {
  const h: FileSystemDirectoryHandle = await (window as any).showDirectoryPicker({ mode: 'readwrite', id: 'session-studio' })
  await db.ajustes.put({ clave: CLAVE, valor: h }); await copiarAhora(); return h.name
}
export async function quitarCarpeta() { await db.ajustes.delete(CLAVE) }
export async function estadoCopia(): Promise<{ carpeta: string; permiso: boolean; ultima: number | null } | null> {
  const h = await getH(); if (!h) return null
  return { carpeta: h.name, permiso: (await (h as any).queryPermission({ mode: 'readwrite' })) === 'granted', ultima: ((await db.ajustes.get('ultimaCopia'))?.valor as number) ?? null }
}
export const copiaHecha = async () => { await db.ajustes.put({ clave: 'ultimaCopia', valor: Date.now() }); await db.ajustes.delete('falloCopia') }
/** Escribe el JSON de copia. Si el navegador pidió de nuevo el permiso, hay que llamarlo desde un clic (pedir=true). */
export async function copiarAhora(pedir = false): Promise<boolean> {
  const h = await getH(); if (!h) return false
  const p = (h as any)
  if ((await p.queryPermission({ mode: 'readwrite' })) !== 'granted' && !(pedir && (await p.requestPermission({ mode: 'readwrite' })) === 'granted')) return false
  sucio = false // antes de leer: lo que cambie mientras se escribe entra en la siguiente copia
  try {
    const w = await (await h.getFileHandle('session-studio-copia-automatica.json', { create: true })).createWritable()
    await w.write(JSON.stringify(await exportarTodo())); await w.close()
    await copiaHecha(); return true
  } catch (e) { sucio = true; throw e }
}
export async function descargarCopia() {
  descargar(new Blob([JSON.stringify(await exportarTodo(), null, 1)], { type: 'application/json' }), `session-studio-copia-${hoyISO()}.json`); await copiaHecha()
}
export function iniciarAutocopia() {
  if (iniciada) return; iniciada = true
  for (const t of [db.tareas, db.sesiones]) { t.hook('creating', () => { sucio = true }); t.hook('updating', () => { sucio = true }); t.hook('deleting', () => { sucio = true }) }
  setInterval(() => { if (sucio) copiarAhora().catch(e => { console.error(e); return db.ajustes.put({ clave: 'falloCopia', valor: Date.now() }) }) }, 60_000)
  // Pide al navegador que no borre los datos si falta espacio (Chrome decide solo, sin preguntar).
  navigator.storage?.persist?.().catch(() => {})
}
/** La lista de jugadores vive en `ajustes`, fuera de los avisos de cambio de tareas y sesiones. */
export const cambioPlantel = () => { sucio = true; return db.ajustes.put({ clave: 'cambioPlantel', valor: Date.now() }) }

const DIA = 864e5, marca = async (k: string) => ((await db.ajustes.get(k))?.valor as number | undefined) ?? null
export interface Situacion { ultima: number | null; ultimoCambio: number; primerCambio: number; pospuesta: number | null; parada: boolean }
export async function situacionCopia(): Promise<Situacion> {
  const [ses, tar, borradas, ultima, pospuesta, fallo, plantel, copia] = await Promise.all([db.sesiones.toArray(), db.tareas.toArray(), leerBorradas(), marca('ultimaCopia'), marca('copiaPospuesta'), marca('falloCopia'), marca('cambioPlantel'), estadoCopia()])
  const marcas = [...ses.map(s => s.modificada), ...tar.map(selloTarea), ...Object.values(borradas), plantel ?? 0].filter(Boolean)
  return { ultima, pospuesta, ultimoCambio: marcas.reduce((a, b) => Math.max(a, b), 0), primerCambio: marcas.concat(ses.map(s => s.creada)).reduce((a, b) => Math.min(a, b), Infinity), parada: !!copia && (!copia.permiso || !!fallo) }
}
/** «parada»: hay carpeta pero no se puede escribir en ella. «vieja»: más de 7 días con cambios sin copiar. */
export function faltaCopia(x: Situacion, ahora = Date.now()): 'parada' | 'vieja' | null {
  if (!x.ultimoCambio || x.ultimoCambio <= (x.ultima ?? 0) || (x.pospuesta ?? 0) > ahora) return null
  if (x.parada) return 'parada'
  return ahora - (x.ultima ?? x.primerCambio) > 7 * DIA ? 'vieja' : null
}
export const posponerCopia = () => db.ajustes.put({ clave: 'copiaPospuesta', valor: Date.now() + 3 * DIA })
