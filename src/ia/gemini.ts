// Cliente Gemini (API REST de Google AI). La clave se guarda en localStorage del navegador:
// NO está protegida frente a quien use este navegador ni frente a extensiones/XSS. Para protegerla de verdad haría falta un proxy
// (p. ej. Cloudflare Workers) — pendiente de autorización. La clave solo viaja en la cabecera x-goog-api-key hacia Google.
const BASE = 'https://generativelanguage.googleapis.com/v1beta'
const K = 'ss.gemini.key', M = 'ss.gemini.model'
export const recordarClave = () => localStorage.getItem('ss.gemini.recordar') === '1'
export const setRecordarClave = (v: boolean) => { localStorage.setItem('ss.gemini.recordar', v ? '1' : '0'); const k = getKey(); if (k) setKey(k) }
export const getKey = () => sessionStorage.getItem(K) ?? localStorage.getItem(K) ?? ''
export const setKey = (k: string) => { sessionStorage.setItem(K, k.trim()); recordarClave() ? localStorage.setItem(K, k.trim()) : localStorage.removeItem(K) }
export const borrarKey = () => { sessionStorage.removeItem(K); localStorage.removeItem(K); localStorage.removeItem(M) }
export const getModelo = () => localStorage.getItem(M) ?? ''
export const setModelo = (m: string) => localStorage.setItem(M, m)
// Sin exigir prefijo: Google cambió el tipo de clave en 2026 y «AIza…» ya no vale para las nuevas. La validez real la dice Google.
export const formatoValido = (k: string) => /^[\w.-]{20,}$/.test(k.trim())
/** El Flash estable más reciente; `ms` viene ordenado de menor a mayor versión. */
export const modeloRecomendado = (ms: string[]) => ms.filter(m => /^gemini-[\d.]+-flash$/.test(m)).at(-1) ?? ms.find(m => /flash/.test(m) && !/lite|preview|exp/.test(m)) ?? ms[0]

export class IAError extends Error { constructor(msg: string, public codigo: 'clave' | 'cuota' | 'red' | 'servidor' | 'respuesta' | 'tiempo' | 'config') { super(msg) } }
async function http(path: string, key: string, init?: RequestInit, ms = 90000) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms)
  try {
    const r = await fetch(BASE + path, { ...init, signal: ac.signal, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' } })
    if (r.ok) return r.json()
    const body = await r.json().catch(() => ({})); const det = body?.error?.message ?? ''
    if (r.status === 400 && /API key/i.test(det)) throw new IAError('La clave no es válida.', 'clave')
    if (r.status === 401 || r.status === 403) throw new IAError('Clave rechazada o sin permiso para este modelo (' + r.status + '). Si la acabas de crear, espera un minuto y prueba otra vez.', 'clave')
    if (r.status === 429) throw new IAError('Límite de uso alcanzado (429). Espera un poco o elige otro modelo; las cuotas dependen del modelo y de tu proyecto.', 'cuota')
    if (r.status >= 500) throw new IAError('Gemini no está disponible ahora mismo (' + r.status + '). Inténtalo de nuevo.', 'servidor')
    throw new IAError(`Error ${r.status}: ${det.slice(0, 200)}`, 'respuesta')
  } catch (e: any) {
    if (e instanceof IAError) throw e
    if (e.name === 'AbortError') throw new IAError('La petición tardó demasiado (tiempo agotado).', 'tiempo')
    throw new IAError('Sin conexión con Gemini. Revisa tu conexión a internet.', 'red')
  } finally { clearTimeout(t) }
}
export async function listarModelos(key: string): Promise<string[]> {
  const d = await http('/models?pageSize=200', key)
  return (d.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /gemini/i.test(m.name) && !/embed|tts|image|live|audio|robotics|computer/i.test(m.name))
    .map((m: any) => (m.name as string).replace('models/', '')).sort()
}
export interface Imagen { mime: string; data: string }
/** Partes del mensaje de usuario: texto y, si las hay, las fotos (base64 sin prefijo). */
export const partesUsuario = (user: string, img?: Imagen | Imagen[]) => [{ text: user }, ...(img ? [img].flat() : []).map(i => ({ inlineData: { mimeType: i.mime, data: i.data } }))]
export async function generarJSON(system: string, user: string, temperatura = 0.8, img?: Imagen | Imagen[], ms?: number): Promise<any> {
  const key = getKey(), modelo = getModelo()
  if (!key) throw new IAError('Falta la clave de Gemini: configúrala en Ajustes.', 'config')
  if (!modelo) throw new IAError('Elige un modelo en Ajustes → Inteligencia artificial.', 'config')
  const d = await http(`/models/${encodeURIComponent(modelo)}:generateContent`, key, { method: 'POST', body: JSON.stringify({
    systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: partesUsuario(user, img) }],
    generationConfig: { responseMimeType: 'application/json', temperature: temperatura } }) }, ms)
  const c = d.candidates?.[0]
  if (!c?.content?.parts?.length) throw new IAError(d.promptFeedback?.blockReason ? 'Gemini bloqueó la petición: ' + d.promptFeedback.blockReason : 'Gemini no devolvió contenido.', 'respuesta')
  const txt = c.content.parts.map((p: any) => p.text ?? '').join('').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  try { return JSON.parse(txt) } catch { throw new IAError(c.finishReason === 'MAX_TOKENS' ? 'La respuesta se cortó (demasiado larga).' : 'La respuesta no es JSON válido.', 'respuesta') }
}
