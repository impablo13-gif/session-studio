// Partes de la sesión: orden y color comunes a biblioteca, ficha y editor.
export const SECCIONES = ['CALENTAMIENTO', 'PARTE PRINCIPAL', 'VUELTA A LA CALMA', ''] as const

export const nombreSeccion = (s: string) => s || 'SIN PARTE ASIGNADA'
const clave = (s: string) => s.toUpperCase()
export const ordenSeccion = (s: string) => { const i = (SECCIONES as readonly string[]).indexOf(clave(s)); return i < 0 ? SECCIONES.length : i }
/** Banda rellena (etiqueta) */
export const bandaSeccion = (s: string) => clave(s).startsWith('CALENT') ? 'bg-balon text-pizarra' : clave(s).startsWith('PARTE') ? 'bg-acento text-white' : clave(s).startsWith('VUELTA') ? 'bg-ok text-white' : 'bg-pizarra text-white'
/** Fondo suave con filo a la izquierda (cabecera de bloque) */
export const tinteSeccion = (s: string) => 'border-l-8 ' + (clave(s).startsWith('CALENT') ? 'border-l-balon bg-balon/15' : clave(s).startsWith('PARTE') ? 'border-l-acento bg-acento/10' : clave(s).startsWith('VUELTA') ? 'border-l-ok bg-ok/10' : 'border-l-pizarra bg-pizarra/5')

/** Número de sesión de origen (los PowerPoint solo lo traen en el nombre del archivo). */
export const numSesion = (p?: { ruta: string; sesionNum?: string | null }) => Number(p?.sesionNum || parseInt(p?.ruta ?? '', 10)) || 0
