// Copia automática a una carpeta elegida por el usuario (File System Access API: Chrome/Edge). Sin nube.
import { db, exportarTodo } from './db'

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
/** Escribe el JSON de copia. Si el navegador pidió de nuevo el permiso, hay que llamarlo desde un clic (pedir=true). */
export async function copiarAhora(pedir = false): Promise<boolean> {
  const h = await getH(); if (!h) return false
  const p = (h as any)
  if ((await p.queryPermission({ mode: 'readwrite' })) !== 'granted' && !(pedir && (await p.requestPermission({ mode: 'readwrite' })) === 'granted')) return false
  const w = await (await h.getFileHandle('session-studio-copia-automatica.json', { create: true })).createWritable()
  await w.write(JSON.stringify(await exportarTodo())); await w.close()
  sucio = false; await db.ajustes.put({ clave: 'ultimaCopia', valor: Date.now() }); return true
}
export function iniciarAutocopia() {
  if (iniciada) return; iniciada = true
  for (const t of [db.tareas, db.sesiones]) { t.hook('creating', () => { sucio = true }); t.hook('updating', () => { sucio = true }); t.hook('deleting', () => { sucio = true }) }
  setInterval(() => { if (sucio) copiarAhora().catch(() => {}) }, 60_000)
}
