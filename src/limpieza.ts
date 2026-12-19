/** Arregla el texto roto de la extracción de PDF/PPTX: viñetas sueltas, numeración separada de su texto y líneas cortadas a mitad de frase. */
export function limpiarTexto(src: string): string {
  const L = src.replace(/\r/g, '').split('\n').map(l => l.replace(/[ \t]+$/g, '').replace(/^[ \t]+/, ''))
  const out: string[] = []
  const solta = (l: string) => /^[•·▪●◦\-–—]+$/.test(l)
  for (let i = 0; i < L.length; i++) {
    let l = L[i]
    if (solta(l)) continue
    if (/^\d{1,2}[.)]$/.test(l)) { let j = i + 1; while (j < L.length && (L[j] === '' || solta(L[j]))) j++; if (j < L.length) { l = l + ' ' + L[j]; i = j } }
    const prev = out[out.length - 1]
    // Une con la línea anterior si esta continúa la frase (empieza en minúscula y la anterior no terminó).
    if (prev && l && /^[a-záéíóúñü(]/.test(l) && !/[.:;!?]$/.test(prev) && !/^\d{1,2}[.)]\s/.test(l)) out[out.length - 1] = prev + ' ' + l
    else out.push(l)
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
/** Nombre sugerido: primera línea con contenido, recortada. */
export function nombreSugerido(desc: string): string {
  const l = limpiarTexto(desc).split('\n').find(x => x.length > 3) ?? ''
  return l.length > 60 ? l.slice(0, 57).replace(/\s+\S*$/, '') + '…' : l
}
export const CAMPOS_TEXTO = ['descripcion', 'objetivos', 'observaciones', 'reglas', 'consignas', 'correcciones', 'variables', 'progresiones', 'indicadores', 'material', 'fundamentacion', 'contenidos', 'comportamientos'] as const
