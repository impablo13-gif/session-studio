// Exportadores locales (sin servicios externos): PDF, Excel, PowerPoint y PNG. Las librerías pesadas se cargan solo al exportar.
import type { Jugador, Sesion, Tarea } from './db'
import { horario, listaDetalles, materialDe, minReales } from './plan'
import { textoSeries } from './series'
import { hoyISO } from './fecha'

export interface Item { hora?: string; nota?: string; n: number; nombre: string; min: number | null; espacio: string; texto: string; objetivos: string; adaptacion: string; img: string | null; campo?: any }
export interface DBloque { hora?: string; nombre: string; min: number; objetivo: string; obs: string; tareas: Item[] }
export interface Doc { titulo: string; meta: [string, string][]; parrafos: [string, string][]; bloques: DBloque[]; sesion?: CabeceraSesion }
/** Cabecera de la hoja de sesión; se puede cambiar al exportar. `fecha` en ISO. */
export interface CabeceraSesion { numero: string; fecha: string; hora: string; lugar: string; jugadores: string }
export type Formato = 'pdf' | 'xlsx' | 'pptx' | 'png' | 'campo' | 'ficha' | 'sesion' | 'pack' // pack: hoja de sesión + carpeta (ZIP) con una hoja de tarea por archivo

const sum = (ts: { duracionMin: number | null }[]) => ts.reduce((a, t) => a + (t.duracionMin ?? 0), 0)

const conDetalles = (t: Tarea) => [t.descripcion, listaDetalles(t).map(([k, v]) => `${k}: ${v}`).join('\n')].filter(Boolean).join('\n\n')
/** `plantel` solo sirve para los nombres, que no se exportan salvo que se marque la opción. */
export function docDeSesion(s: Sesion, plantel: Jugador[] = []): Doc {
  const nombres = (ids: string[] = []) => ids.map(id => plantel.find(j => j.id === id)?.nombre).filter(Boolean).join(', ')
  const h = horario(s), rango = (x?: { ini: string; fin: string }) => (x ? `${x.ini}-${x.fin}` : undefined)
  const total = s.bloques.reduce((a, b) => a + sum(b.tareas), 0)
  return {
    titulo: s.nombre || 'Sesión',
    sesion: { numero: s.nombre.match(/(?:sesi[oó]n\s*(?:n?[º.]\s*)?|^\s*(?=\d+\s*\.))(\d+)/i)?.[1] ?? 'XX', fecha: s.fecha, hora: s.horaInicio || '10:30', lugar: s.lugar?.trim() || 'Agustín Mourís',
      jugadores: `Jugadores disponibles: ${s.jugadores ?? ''}${s.jugadores != null && s.porteros != null ? ` + ${s.porteros}` : ''}` },
    meta: ([['Temporada', s.temporada], ['Fecha', s.fecha], ['Día', s.dia ?? ''], ['Equipo', s.equipo], ['Categoría', s.categoria], ['Microciclo', s.microciclo], ['Lugar', s.lugar ?? ''], ['Jugadores', s.jugadores != null ? String(s.jugadores) : ''], ['Porteros', s.porteros != null ? String(s.porteros) : ''], ['Intensidad', s.intensidad ?? ''], ['Hora', s.horaInicio ?? ''], ['Entrenadores', s.entrenadores ?? ''], ['Duración', `${total} min${s.duracionPrevista ? ` (prevista ${s.duracionPrevista})` : ''}`]] as [string, string][]).filter(m => m[1]),
    parrafos: ([['Objetivo principal', s.objetivoPrincipal], ['Justificación metodológica', s.justificacion ?? ''], ['Material', materialDe(s)], ['Observaciones', s.observaciones], ['Asistentes', nombres(s.asistencia)], ['Equipos', (s.equipos ?? []).map((e, i) => `${i + 1}) ${nombres(e)}`).filter(x => x.length > 3).join('  ')], ['Después de entrenar', s.balance ?? '']] as [string, string][]).filter(p => p[1]),
    bloques: s.bloques.map(b => ({
      nombre: b.nombre, hora: rango(h?.bloques[b.uid]), min: sum(b.tareas), objetivo: b.objetivo, obs: b.observaciones,
      tareas: b.tareas.map((t, i) => ({ hora: rango(h?.tareas[t.uid]), nota: [minReales(t.segReales) && `Real: ${minReales(t.segReales)} min.`, t.nota?.trim()].filter(Boolean).join(' ') || undefined, n: i + 1, nombre: t.snapshot.nombre || '(sin nombre)', min: t.duracionMin, espacio: t.snapshot.espacio, texto: [t.series && `Series: ${textoSeries(t.series)}`, conDetalles(t.snapshot)].filter(Boolean).join('\n\n'), objetivos: t.snapshot.objetivos, adaptacion: t.adaptacion.trim(), img: t.snapshot.grafico, campo: t.snapshot.campograma })),
    })),
  }
}
export function docDeTarea(t: Tarea): Doc {
  return {
    titulo: t.nombre || 'Tarea', meta: ([['Sección', t.seccion], ['Espacio', t.espacio], ['Jugadores', t.jugadores]] as [string, string][]).filter(m => m[1]), parrafos: [],
    bloques: [{ nombre: t.seccion || 'Tarea', min: t.duracionMin ?? 0, objetivo: '', obs: '', tareas: [{ n: 1, nombre: t.nombre || '(sin nombre)', min: t.duracionMin, espacio: t.espacio, texto: conDetalles(t), objetivos: t.objetivos, adaptacion: '', img: t.grafico, campo: t.campograma }] }],
  }
}

export interface Opciones { esquemas: boolean; observaciones: boolean; notas: boolean; horas: boolean; nombres: boolean }
export const OPC_DEF: Opciones = { esquemas: true, observaciones: true, notas: true, horas: true, nombres: false }
/** Quita del documento lo que el usuario no quiere en la exportación. */
export function aplicarOpciones(d: Doc, o: Opciones): Doc {
  return { ...d, parrafos: d.parrafos.filter(([k]) => (k === 'Asistentes' || k === 'Equipos' ? o.nombres : k === 'Observaciones' ? o.observaciones : k === 'Después de entrenar' ? o.notas : true)),
    bloques: d.bloques.map(b => ({ ...b, hora: o.horas ? b.hora : undefined, obs: o.observaciones ? b.obs : '', tareas: b.tareas.map(t => ({ ...t, hora: o.horas ? t.hora : undefined, img: o.esquemas ? t.img : null, adaptacion: o.notas ? t.adaptacion : '', nota: o.notas ? t.nota : undefined })) })) }
}
/** La vuelta a la calma de las sesiones del club (misma tarea y dibujo que en la biblioteca). */
const CALMA: Item = { n: 1, nombre: 'Vuelta a la calma', min: 8, espacio: '', texto: 'Estiramientos balísticos\nMovilidad de cadera\nCore\nFoam roller', objetivos: 'recuperación y relajación post-esfuerzo.', adaptacion: '', img: './img-tareas/5f7e026eb63f.png' }
/** Añade la vuelta a la calma si la sesión no trae ya una. */
export function conCalma(d: Doc): Doc {
  const es = (x: { nombre: string }) => /calma/i.test(x.nombre)
  if (d.bloques.some(b => b.tareas.some(t => es(b) || es(t)))) return d
  const vacio = d.bloques.find(es)
  const bloque = { ...(vacio ?? { nombre: 'Vuelta a la calma', objetivo: '', obs: '' }), min: CALMA.min!, tareas: [CALMA] }
  return { ...d, bloques: [...d.bloques.filter(b => b !== vacio), bloque] }
}
/** Redibuja los campogramas hechos en la app con balón y en naranja y azul (salvo que el texto nombre otros colores). No toca los sacados de las sesiones. */
async function conRetoquesClub(d: Doc): Promise<Doc> {
  const { aColoresClub, conBalon } = await import('./campograma/diagramModel.js')
  const tarea = async (t: Item): Promise<Item> => {
    if (!t.campo?.elements || t.campo.detectado) return t
    const conNombres = /\b(roj|granate|blanc|gris)/i.test([t.nombre, t.texto, t.objetivos, t.adaptacion].join(' '))
    const campo = conBalon(conNombres ? t.campo : aColoresClub(t.campo), t.nombre)
    if (campo === t.campo && !campo.elements.some((e: any) => e.type === 'balon')) return t // con balón se redibuja siempre: los guardados lo llevan casi invisible
    try { return { ...t, campo, img: t.img && await (await import('./campograma/raster')).rasterizarDiagrama(campo) } } catch { return t } // sin redibujar, sale el esquema original
  }
  const bloques: DBloque[] = []
  for (const b of d.bloques) { const tareas: Item[] = []; for (const t of b.tareas) tareas.push(await tarea(t)); bloques.push({ ...b, tareas }) }
  return { ...d, bloques }
}
const slug = (s: string) => (s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'documento')
export function descargar(blob: Blob, nombre: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

interface Img { url: string; w: number; h: number; el?: HTMLImageElement }
/** Resuelve cada esquema (ruta relativa o data URL) a data URL con sus dimensiones. */
async function cargarImagenes(d: Doc): Promise<Map<string, Img>> {
  const out = new Map<string, Img>()
  for (const src of new Set(d.bloques.flatMap(b => b.tareas.map(t => t.img)).filter(Boolean) as string[])) {
    try {
      let url = src
      if (!src.startsWith('data:')) { const b = await (await fetch(src)).blob(); url = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsDataURL(b) }) }
      const im = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url })
      out.set(src, { url, w: im.naturalWidth, h: im.naturalHeight, el: im })
    } catch { /* esquema ilegible: se exporta la tarea sin imagen */ }
  }
  return out
}
/** Identidad del club (Ajustes → Marca): nombre, color y escudo se aplican a todas las exportaciones. */
export interface Marca { club: string; color: string; logo: string }
export const leerMarca = (): Marca => ({ club: '', color: '#1456e0', logo: '', ...JSON.parse(localStorage.getItem('ss.marca') || '{}') })
interface MarcaImg extends Marca { img?: Img }
async function cargarMarca(): Promise<MarcaImg> {
  const m: MarcaImg = leerMarca()
  if (m.logo) try { const el = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = m.logo }); m.img = { url: m.logo, w: el.naturalWidth, h: el.naturalHeight, el } } catch { /* escudo ilegible: se omite */ }
  return m
}
const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.replace('#', '').padEnd(6, '0'), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
const latin = (s: string) => s.replace(/[‘’′]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[•·]/g, '-').replace(/…/g, '...').replace(/[^\x00-\xff]/g, '?')

/* ───────── PDF (jsPDF, A4) ───────── */
async function pdf(d: Doc, imgs: Map<string, Img>, m: MarcaImg): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const P = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, M = 12, CW = W - 2 * M
  let y = M
  const hay = (h: number) => { if (y + h > H - M) { P.addPage(); y = M } }
  const texto = (s: string, size = 9.5, bold = false, x = M, w = CW) => {
    P.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size)
    for (const l of P.splitTextToSize(latin(s), w) as string[]) { hay(size * 0.42); y += size * 0.4; P.text(l, x, y) }
    y += 1
  }
  P.setTextColor(30)
  if (m.img) { const lh = 12, lw = Math.min(30, lh * m.img.w / m.img.h); P.addImage(m.img.url, 'PNG', W - M - lw, M - 4, lw, lw * m.img.h / m.img.w, undefined, 'FAST') }
  if (m.club) { P.setTextColor(...rgb(m.color)); texto(m.club, 9, true); P.setTextColor(30) }
  texto(d.titulo, 18, true); P.setDrawColor(...rgb(m.color)).setLineWidth(0.6).line(M, y, W - M, y); y += 3
  if (d.meta.length) texto(d.meta.map(([k, v]) => `${k}: ${v}`).join('   |   '), 9)
  for (const [k, v] of d.parrafos) texto(`${k}: ${v}`)
  for (const b of d.bloques) {
    hay(14); y += 2; P.setFillColor(30, 30, 30).rect(M, y, CW, 6, 'F'); P.setTextColor(255).setFont('helvetica', 'bold').setFontSize(9).text(latin((b.nombre + (b.hora ? '   ' + b.hora : '')).toUpperCase()), M + 2, y + 4.2); P.text(`${b.min} min`, W - M - 2, y + 4.2, { align: 'right' }); y += 8; P.setTextColor(30)
    if (b.objetivo) texto(`Objetivo: ${b.objetivo}`)
    for (const t of b.tareas) {
      const im = t.img ? imgs.get(t.img) : undefined
      const iw = im ? Math.min(60, CW * 0.35) : 0, ih = im ? iw * im.h / im.w : 0, tw = CW - (im ? iw + 4 : 0)
      hay(Math.min(40, Math.max(ih, 20))); const y0 = y
      texto(`${t.hora ? t.hora + '  ' : ''}${t.n}. ${t.nombre}${t.min != null ? `  (${t.min}')` : ''}${t.espacio ? `  - ${t.espacio}` : ''}`, 10.5, true, M, tw)
      if (t.texto) texto(t.texto, 9, false, M, tw)
      if (t.objetivos) texto(`Objetivos: ${t.objetivos}`, 9, false, M, tw)
      if (t.adaptacion) texto(`Adaptacion: ${t.adaptacion}`, 9, false, M, tw)
      if (t.nota) texto(`Tras entrenar: ${t.nota}`, 9, false, M, tw)
      if (im) { P.addImage(im.url, 'PNG', W - M - iw, y0, iw, ih, undefined, 'FAST'); y = Math.max(y, y0 + ih + 1) }
      P.setDrawColor(220).setLineWidth(0.2).line(M, y, W - M, y); y += 2
    }
    if (b.obs) texto(b.obs, 9)
  }
  return P.output('blob')
}

/* ───────── Excel (exceljs) ───────── */
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
async function xlsx(d: Doc, m: MarcaImg): Promise<Blob> {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Sesión')
  ws.columns = [{ width: 18 }, { width: 5 }, { width: 34 }, { width: 8 }, { width: 18 }, { width: 70 }, { width: 40 }, { width: 40 }, { width: 14 }, { width: 40 }]
  if (m.club) ws.addRow([m.club]).font = { bold: true, color: { argb: 'FF' + m.color.slice(1).toUpperCase() } }
  ws.addRow([d.titulo]).font = { bold: true, size: 16 }
  for (const [k, v] of d.meta) ws.addRow([k, v])
  for (const [k, v] of d.parrafos) { const r = ws.addRow([k, v]); ws.mergeCells(r.number, 2, r.number, 8); r.getCell(2).alignment = { wrapText: true, vertical: 'top' } }
  ws.addRow([])
  const h = ws.addRow(['Bloque', 'Nº', 'Tarea', 'Min', 'Espacio', 'Descripción', 'Objetivos', 'Adaptación', 'Hora', 'Tras entrenar'])
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } }; h.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E1E1E' } } })
  for (const b of d.bloques) for (const t of b.tareas) { const r = ws.addRow([b.nombre, t.n, t.nombre, t.min, t.espacio, t.texto, t.objetivos, t.adaptacion, t.hora ?? '', t.nota ?? '']); r.alignment = { wrapText: true, vertical: 'top' } }
  ws.addRow(['TOTAL', '', '', d.bloques.reduce((a, b) => a + b.min, 0)]).font = { bold: true }
  return new Blob([await wb.xlsx.writeBuffer()], { type: MIME_XLSX })
}
/** Biblioteca completa (o la selección que se pase) en una hoja con filtros. */
export async function exportarBibliotecaExcel(tareas: Tarea[]) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Biblioteca')
  const cols: [string, (t: Tarea) => unknown, number][] = [['Nombre', t => t.nombre, 34], ['Sección', t => t.seccion, 18], ['Min', t => t.duracionMin, 6], ['Espacio', t => t.espacio, 18], ['Jugadores', t => t.jugadores, 16], ['Material', t => t.material, 20], ['Objetivos', t => t.objetivos, 40], ['Descripción', t => t.descripcion, 70], ['Variables', t => t.variables, 30], ['Progresiones', t => t.progresiones, 30], ['Estado', t => t.estado, 18], ['Etiquetas', t => t.etiquetas.join(', '), 24]]
  ws.columns = cols.map(([header, , width]) => ({ header, width }))
  ws.getRow(1).font = { bold: true }; ws.views = [{ state: 'frozen', ySplit: 1 }]; ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } }
  for (const t of tareas) { const r = ws.addRow(cols.map(([, f]) => f(t) as any)); r.alignment = { wrapText: true, vertical: 'top' } }
  descargar(new Blob([await wb.xlsx.writeBuffer()], { type: MIME_XLSX }), `biblioteca-${hoyISO()}.xlsx`)
}

/* ───────── PowerPoint (pptxgenjs, 16:9, una diapositiva por tarea) ───────── */
async function pptx(d: Doc, imgs: Map<string, Img>, m: MarcaImg): Promise<Blob> {
  const PptxGenJS = (await import('pptxgenjs')).default
  const p = new PptxGenJS(); p.layout = 'LAYOUT_16x9' // 10 x 5.625 in
  let s = p.addSlide(); s.background = { color: '1E1E1E' }
  if (m.club) s.addText(m.club, { x: 0.6, y: 0.7, w: 6, h: 0.4, fontSize: 16, bold: true, color: m.color.slice(1) })
  if (m.img) { const h = 0.9, w = h * m.img.w / m.img.h; s.addImage({ data: m.img.url, x: 9.4 - w, y: 0.5, w, h }) }
  s.addText(d.titulo, { x: 0.6, y: 1.2, w: 8.8, h: 1.2, fontSize: 34, bold: true, color: 'FFFFFF' })
  s.addText(d.meta.map(([k, v]) => `${k}: ${v}`).join('\n') + d.parrafos.map(([k, v]) => `\n${k}: ${v}`).join(''), { x: 0.6, y: 2.5, w: 8.8, h: 2.6, fontSize: 13, color: 'DDDDDD', valign: 'top', fit: 'shrink' })
  for (const b of d.bloques) for (const t of b.tareas) {
    s = p.addSlide()
    s.addText(`${b.nombre} · ${b.min} min${b.hora ? ' · ' + b.hora : ''}`, { x: 0.4, y: 0.15, w: 9.2, h: 0.3, fontSize: 11, color: m.color.slice(1), bold: true })
    s.addText(`${t.hora ? t.hora + '  ' : ''}${t.n}. ${t.nombre}${t.min != null ? `  (${t.min}')` : ''}`, { x: 0.4, y: 0.45, w: 9.2, h: 0.55, fontSize: 22, bold: true, color: '1E1E1E', fit: 'shrink' })
    const im = t.img ? imgs.get(t.img) : undefined
    const tw = im ? 4.6 : 9.2
    const cuerpo = [t.espacio && `Espacio: ${t.espacio}`, t.texto, t.objetivos && `Objetivos: ${t.objetivos}`, t.adaptacion && `Adaptación: ${t.adaptacion}`, t.nota && `Tras entrenar: ${t.nota}`].filter(Boolean).join('\n\n')
    s.addText(cuerpo, { x: 0.4, y: 1.1, w: tw, h: 4.2, fontSize: cuerpo.length > 900 ? 9 : cuerpo.length > 500 ? 11 : 13, valign: 'top', color: '222222', fit: 'shrink' })
    if (im) { const w = Math.min(4.6, 4.2 * im.w / im.h), h = w * im.h / im.w; s.addImage({ data: im.url, x: 5.0, y: 1.1, w, h }) }
  }
  return (await p.write({ outputType: 'blob' })) as Blob
}

/* ───────── PowerPoint con el campograma del club, editable (una diapositiva por tarea) ───────── */
async function campo(d: Doc, imgs: Map<string, Img>): Promise<Blob> {
  const PptxGenJS = (await import('pptxgenjs')).default
  const { cargarClub, diapoClub, SLIDE } = await import('./campograma/pptxClub')
  const p = new PptxGenJS(), club = await cargarClub(); p.defineLayout(SLIDE); p.layout = SLIDE.name
  for (const b of d.bloques) for (const t of b.tareas) diapoClub(p, club, { titulo: t.nombre, diagrama: t.campo, imagen: t.img ? imgs.get(t.img) : undefined })
  return (await p.write({ outputType: 'blob' })) as Blob
}

/* ───────── Hojas del club: «Modelo tarea» y «Modelo sesión» ───────── */
async function hoja(d: Doc, imgs: Map<string, Img>, deSesion: boolean): Promise<Blob> {
  const { hojaClub } = await import('./campograma/fichaClub')
  const { aDataUrl } = await import('./campograma/render')
  const url = deSesion ? (await import('./campograma/club/hoja-sesion.pptx?url')).default : (await import('./campograma/club/hoja-tarea.pptx?url')).default
  const [plantilla, pista] = await Promise.all([fetch(url).then(r => r.arrayBuffer()), aDataUrl((await import('./campograma/club/pista.jpg')).default)])
  const tareas = d.bloques.flatMap(b => b.tareas.map(t => ({ parte: b.nombre, min: t.min, nombre: t.nombre, objetivos: t.objetivos, imagen: t.img ? imgs.get(t.img) : undefined,
    texto: [t.texto, t.adaptacion && `Adaptación: ${t.adaptacion}`].filter(Boolean).join('\n') })))
  const { zip } = await hojaClub(plantilla, tareas, pista, deSesion && d.sesion ? { ...d.sesion, nombre: `Sesión ${d.sesion.numero.trim() || 'XX'}`, fecha: d.sesion.fecha.split('-').reverse().join('/') } : undefined)
  return await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
}

/** Un documento por tarea, numerado en el orden de la sesión. */
export const archivosTareas = (d: Doc) => d.bloques.flatMap(b => b.tareas.map(t => ({ t, b }))).map(({ t, b }, i) => ({ nombre: `${String(i + 1).padStart(2, '0')}-${slug(t.nombre).slice(0, 60)}.pptx`, doc: { ...d, bloques: [{ ...b, tareas: [t] }] } as Doc }))
async function carpetaTareas(d: Doc, imgs: Map<string, Img>): Promise<Blob> {
  const zip = new (await import('jszip')).default()
  for (const a of archivosTareas(d)) zip.file(a.nombre, await hoja(a.doc, imgs, false))
  return await zip.generateAsync({ type: 'blob' })
}

/* ───────── PNG (lienzo, una imagen larga con la hoja de sesión) ───────── */
async function png(d: Doc, imgs: Map<string, Img>, m: MarcaImg): Promise<Blob> {
  const W = 1240, M = 60, CW = W - 2 * M
  // Se ejecuta dos veces con el mismo código: primero para medir el alto, luego para pintar.
  const dibujar = (ctx: CanvasRenderingContext2D, pintar: boolean) => {
    let y = M
    const lineas = (s: string, w: number) => { const out: string[] = []; for (const par of s.split('\n')) { let l = ''; for (const pal of par.split(' ')) { const t = l ? l + ' ' + pal : pal; if (ctx.measureText(t).width > w && l) { out.push(l); l = pal } else l = t } out.push(l) } return out }
    const txt = (s: string, size: number, bold = false, color = '#1e1e1e', x = M, w = CW) => { ctx.font = `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`; ctx.fillStyle = color; for (const l of lineas(s, w)) { y += size * 1.3; if (pintar) ctx.fillText(l, x, y) } y += 6 }
    if (m.img?.el && pintar) { const h = 70, w = h * m.img.w / m.img.h; ctx.drawImage(m.img.el, W - M - w, M - 20, w, h) }
    if (m.club) txt(m.club, 22, true, m.color)
    txt(d.titulo, 40, true); if (pintar) { ctx.fillStyle = m.color; ctx.fillRect(M, y, CW, 4) } y += 12
    if (d.meta.length) txt(d.meta.map(([k, v]) => `${k}: ${v}`).join('   |   '), 20)
    for (const [k, v] of d.parrafos) txt(`${k}: ${v}`, 20)
    for (const b of d.bloques) {
      y += 16; if (pintar) { ctx.fillStyle = '#1e1e1e'; ctx.fillRect(M, y, CW, 34); ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Arial'; ctx.fillText((b.nombre + (b.hora ? '   ' + b.hora : '')).toUpperCase(), M + 10, y + 24); ctx.textAlign = 'right'; ctx.fillText(`${b.min} min`, W - M - 10, y + 24); ctx.textAlign = 'left' } y += 44
      if (b.objetivo) txt(`Objetivo: ${b.objetivo}`, 19)
      for (const t of b.tareas) {
        const im = t.img ? imgs.get(t.img) : undefined, iw = im ? 380 : 0, ih = im ? iw * im.h / im.w : 0, tw = CW - (im ? iw + 20 : 0), y0 = y
        txt(`${t.hora ? t.hora + '  ' : ''}${t.n}. ${t.nombre}${t.min != null ? `  (${t.min}')` : ''}${t.espacio ? `  ·  ${t.espacio}` : ''}`, 22, true, '#1e1e1e', M, tw)
        if (t.texto) txt(t.texto, 18, false, '#222', M, tw)
        if (t.objetivos) txt(`Objetivos: ${t.objetivos}`, 18, false, '#222', M, tw)
        if (t.adaptacion) txt(`Adaptación: ${t.adaptacion}`, 18, false, '#222', M, tw)
        if (t.nota) txt(`Tras entrenar: ${t.nota}`, 18, false, '#222', M, tw)
        if (im?.el && pintar) ctx.drawImage(im.el, W - M - iw, y0 + 8, iw, ih)
        y = Math.max(y, y0 + ih + 14) + 6; if (pintar) { ctx.fillStyle = '#ddd'; ctx.fillRect(M, y, CW, 1) } y += 10
      }
      if (b.obs) txt(b.obs, 18, false, '#555')
    }
    return y + M
  }
  const alto = dibujar(document.createElement('canvas').getContext('2d')!, false)
  const c = document.createElement('canvas'); c.width = W; c.height = Math.min(alto, 16000) // límite de lienzo de los navegadores
  const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, c.height); dibujar(ctx, true)
  return await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('No se pudo generar el PNG'))), 'image/png'))
}

/** Nombre de archivo como en las sesiones del club: «114. Jueves 24M» (M mañana, T tarde). */
export function nombreClub(c: CabeceraSesion) {
  const dia = c.fecha ? new Date(c.fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long' }) : ''
  const cuando = dia && ` ${dia[0].toUpperCase()}${dia.slice(1)} ${+c.fecha.slice(8)}${c.hora >= '14:00' ? 'T' : 'M'}`
  return `${c.numero.trim().replace(/[\\/:*?"<>|]/g, '-') || 'XX'}.${cuando}`
}
/** Genera el archivo sin descargarlo (para la vista previa). */
export async function generar(d0: Doc, f: Formato, o: Opciones = OPC_DEF): Promise<{ blob: Blob; nombre: string; doc: Doc; extra?: { blob: Blob; nombre: string } }> {
  const base = aplicarOpciones(f === 'sesion' || f === 'pack' ? conCalma(d0) : d0, f === 'campo' || f === 'ficha' || f === 'sesion' || f === 'pack' ? OPC_DEF : o)
  const d = f === 'xlsx' ? base : await conRetoquesClub(base)
  // Sin campograma sale la pista en blanco, como ya hacen las hojas del club y el PowerPoint de campogramas.
  if (d.sesion && o.esquemas && (f === 'pdf' || f === 'pptx' || f === 'png')) { const pista = (await import('./campograma/club/pista.jpg')).default; d.bloques = d.bloques.map(b => ({ ...b, tareas: b.tareas.map(t => ({ ...t, img: t.img || pista })) })) }
  const imgs = f === 'xlsx' ? new Map<string, Img>() : await cargarImagenes(d), m = await cargarMarca()
  const blob = f === 'pdf' ? await pdf(d, imgs, m) : f === 'xlsx' ? await xlsx(d, m) : f === 'pptx' ? await pptx(d, imgs, m) : f === 'campo' ? await campo(d, imgs) : f === 'ficha' ? await hoja(d, imgs, false) : f === 'sesion' || f === 'pack' ? await hoja(d, imgs, true) : await png(d, imgs, m)
  const extra = f === 'pack' ? { blob: await carpetaTareas(d, imgs), nombre: `${d.sesion ? nombreClub(d.sesion) + ' - tareas' : slug(d.titulo) + '-tareas'}.zip` } : undefined
  if (d.sesion) return { extra, blob, nombre: `${nombreClub(d.sesion)}${f === 'campo' ? ' - campogramas.pptx' : f === 'ficha' ? ' - hojas de tarea.pptx' : f === 'sesion' || f === 'pack' ? '.pptx' : '.' + f}`, doc: d }
  return { extra, blob, nombre: `${slug(d.titulo)}${f === 'campo' ? '-campograma.pptx' : f === 'ficha' ? '-hoja-tarea.pptx' : f === 'sesion' || f === 'pack' ? '-hoja-sesion.pptx' : '.' + f}`, doc: d }
}
export async function exportar(d: Doc, f: Formato, o: Opciones = OPC_DEF) { const r = await generar(d, f, o); descargar(r.blob, r.nombre) }
