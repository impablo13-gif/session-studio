// Grupos de términos equivalentes en el lenguaje del futsal (lista editable; heurística local, sin servicios externos).
// Cada palabra se compara por raíz, así que "presionar" encuentra "presión".
export const GRUPOS: string[][] = [
  ['pivot', 'pivote', 'pivots', 'pivotes', 'pivo'], ['portero', 'porteros', 'gk', 'guardameta', 'arquero', 'porteria'],
  ['salida', 'iniciar', 'inicio', 'construccion', 'construir', 'sacar', 'saque'], ['presion', 'presionar', 'pressing', 'presionante', 'presionantes'],
  ['finalizacion', 'finalizar', 'remate', 'rematar', 'tiro', 'disparo', 'disparar', 'chute'], ['superioridad', 'ventaja', 'sobrecarga', 'mas jugadores'],
  ['inferioridad', 'desventaja', 'menos jugadores'], ['defensa', 'defender', 'defensivo', 'defensiva', 'marcaje', 'marcar'], ['ataque', 'atacar', 'ofensivo', 'ofensiva', 'ofensivos'],
  ['abp', 'balon parado', 'estrategia', 'estrategias', 'jugada ensayada', 'saque de esquina', 'corner'], ['calentamiento', 'activacion', 'activar'],
  ['transicion', 'transiciones', 'contraataque', 'repliegue', 'replegar'], ['rondo', 'rondos', 'toro'], ['duelo', 'duelos', 'dualidad', 'dualidades', '1 vs 1', '1x1', 'uno contra uno'],
  ['pase', 'pases', 'pasar', 'circulacion', 'combinacion'], ['conduccion', 'conducir', 'regate', 'regatear', 'driblar'], ['control', 'controlar', 'orientado', 'recepcion'],
  ['fijar', 'fijacion', 'fijaciones'], ['cortina', 'bloqueo', 'bloqueos', 'pantalla'], ['recuperacion', 'recuperar', 'vuelta a la calma', 'estiramientos', 'regenerativo'],
  ['juego reducido', 'reducido', 'espacio reducido'], ['amplitud', 'banda', 'carril', 'carriles', 'ancho'], ['profundidad', 'desmarque', 'desmarques', 'ruptura'],
]
const quitar = ['amientos', 'amiento', 'aciones', 'acion', 'iones', 'ion', 'adores', 'ador', 'ando', 'iendo', 'ados', 'adas', 'ado', 'ada', 'es', 's', 'ar', 'er', 'ir', 'o', 'a']
/** Raíz ligera en español (sin tildes ya normalizadas). No es un lematizador: solo acerca formas de la misma palabra. */
export const raiz = (w: string) => { if (w.length < 5) return w; for (const s of quitar) if (w.endsWith(s) && w.length - s.length >= 4) return w.slice(0, -s.length); return w }
const indice = new Map<string, number[]>()
GRUPOS.forEach((g, i) => g.forEach(t => t.split(' ').forEach(p => { const k = raiz(p); if (k.length >= 3) indice.set(k, [...(indice.get(k) ?? []), i]) })))
/** Alternativas (raíces) con las que puede aparecer una palabra de la consulta. */
export function alternativas(tok: string): string[] {
  const r = raiz(tok); const out = new Set([r]); for (const i of indice.get(r) ?? []) GRUPOS[i].forEach(t => { if (!t.includes(' ')) out.add(raiz(t)) })
  return [...out]
}
