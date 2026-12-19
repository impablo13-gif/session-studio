// Avisos con "Deshacer": en vez de pedir confirmación antes de borrar, se borra y se ofrece recuperar unos segundos.
export interface Aviso { id: number; texto: string; deshacer?: () => unknown }
let n = 0, lista: Aviso[] = []
const oyentes = new Set<(l: Aviso[]) => void>()
const emitir = () => oyentes.forEach(f => f(lista))
export const suscribir = (f: (l: Aviso[]) => void) => { oyentes.add(f); f(lista); return () => { oyentes.delete(f) } }
export const quitar = (id: number) => { lista = lista.filter(a => a.id !== id); emitir() }
export function avisar(texto: string, deshacer?: Aviso['deshacer'], ms = 8000) {
  const a = { id: ++n, texto, deshacer }; lista = [...lista, a]; emitir(); setTimeout(() => quitar(a.id), ms)
}
