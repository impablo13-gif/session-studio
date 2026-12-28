// Hojas del club rellenando sus propios PowerPoint (importer/plantillas.py): «Modelo tarea» y «Modelo sesión».
// Cada ficha es un solo grupo (cajas + campograma) y el campograma ocupa todo el hueco derecho.
import JSZip from 'jszip'

export interface TareaFicha { parte: string; min: number | null; nombre: string; texto: string; objetivos: string; imagen?: { url: string; w: number; h: number } }
export interface Cabecera { nombre: string; fecha: string; hora: string; lugar: string; jugadores: string }

const E = 12700 // EMU por punto
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
/** Cambia el párrafo que lleva la marca por uno igual por cada línea del texto. */
export function rellenar(xml: string, marca: string, texto: string) {
  const m = `{{${marca}}}`
  return xml.replace(/<a:p>[\s\S]*?<\/a:p>/g, p => (p.includes(m) ? texto.split('\n').map(l => p.replace(m, () => esc(l))).join('') : p))
}
const etiqueta = (parte: string) => (/calent/i.test(parte) ? 'CALENTAMIENTO' : /calma/i.test(parte) ? 'V. CALMA' : 'EJERCICIO')

/** Sin `cabecera`: hoja de tarea (una por página). Con ella: hoja de sesión. */
export async function hojaClub(plantilla: ArrayBuffer | Uint8Array, tareas: TareaFicha[], pistaVacia: string, cabecera?: Cabecera) {
  const zip = await JSZip.loadAsync(plantilla), leer = (n: string) => zip.file(n)!.async('string')
  const trozos = (await leer('ppt/slides/slide1.xml')).split('<!--corte-->')
  const inicio = trozos[0], fin = trozos.at(-1)!, rels = await leer('ppt/slides/_rels/slide1.xml.rels')
  const [cab, banda, ficha] = cabecera ? trozos.slice(1, 4) : ['', '', trozos[1]]
  const paginas: { cuerpo: string[]; rels: string[] }[] = []
  let y = 0, parte: string | null = null, medios = 0
  const nueva = () => { paginas.push({ cuerpo: [], rels: [] }); return paginas.at(-1)! }

  if (cabecera) { // como en las sesiones del club: equipos, lesionados y cargas se dejan en blanco para rellenar a mano
    let c = cab
    const h = cabecera
    for (const [k, v] of [['SESION', h.nombre.toUpperCase()], ['LUGAR', h.lugar], ['HORA', h.hora], ['FECHA', h.fecha], ['JUGADORES', h.jugadores], ['LESIONADOS', 'LESIONADOS: '], ['CARGAS', 'GESTIÓN CARGAS: '], ['OBJ1', ''], ['OBJ2', '']])
      c = rellenar(c, k, v.replace(/\n/g, ' '))
    nueva().cuerpo.push(c); y = 125
  }
  for (const t of tareas) {
    let pag = paginas.at(-1)
    if (!cabecera) { pag = nueva(); y = 0 }
    else {
      const cambia = t.parte !== parte
      if ((cambia && parte !== null) || y + (cambia ? 20 : 0) + 159 > 712) { pag = nueva(); y = cambia ? 22 : 48 }
      if (cambia) { pag!.cuerpo.push(rellenar(banda, 'PARTE', t.parte.toUpperCase()).replace(/(<a:off x="-?\d+" y=")-?\d+/, `$1${y * E}`)); y += y === 125 ? 20 : 26; parte = t.parte }
    }
    // El campograma llena el hueco (411–538 × 0–158 pt); el apaisado va girado, como en las sesiones del club.
    const url = t.imagen?.url ?? pistaVacia, gira = !t.imagen || t.imagen.w > t.imagen.h
    const ext = url.startsWith('data:image/png') ? 'png' : 'jpeg', nombre = `campo${++medios}.${ext}`, rid = `rIdCampo${medios}`
    zip.file('ppt/media/' + nombre, url.slice(url.indexOf(',') + 1), { base64: true })
    pag!.rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${nombre}"/>`)
    const [px, py, pw, ph] = gira ? [395.5, 15.5, 158, 127] : [411, 0, 127, 158]
    let b = ficha.replace('rIdCampo', rid).replace('{{ROT}}', gira ? '16200000' : '0').replace('{{Y}}', String(y * E))
    for (const [k, v] of [['PX', px], ['PY', py], ['PW', pw], ['PH', ph]] as const) b = b.replace(`{{${k}}}`, String(Math.round(v * E)))
    // Texto largo: letra más pequeña para que no se salga de su caja.
    const sz = t.texto.length > 1200 ? '500' : t.texto.length > 800 ? '600' : t.texto.length > 450 ? '700' : '800'
    b = b.replace(/<a:p>[\s\S]*?<\/a:p>/g, p => (p.includes('{{TEXTO}}') ? p.replace('sz="800"', `sz="${sz}"`) : p))
    b = rellenar(b, 'MIN', t.min != null ? `${t.min}’` : '’')
    b = rellenar(b, 'PARTE', etiqueta(t.parte))
    b = rellenar(b, 'TITULO', t.nombre)
    b = rellenar(b, 'OBJETIVOS', `Objetivos: ${t.objetivos.replace(/\n/g, ' ')}`)
    b = rellenar(b, 'TEXTO', t.texto)
    pag!.cuerpo.push(b); y += 166
  }
  if (!paginas.length) nueva()

  let tipos = await leer('[Content_Types].xml'), pres = await leer('ppt/presentation.xml'), presRels = await leer('ppt/_rels/presentation.xml.rels')
  for (const [ext, mime] of [['png', 'image/png'], ['jpeg', 'image/jpeg']]) if (!tipos.includes(`Extension="${ext}"`)) tipos = tipos.replace('<Default ', `<Default Extension="${ext}" ContentType="${mime}"/><Default `)
  paginas.forEach((pag, i) => {
    let id = 1
    const n = i + 1, xml = (inicio + pag.cuerpo.join('') + fin).replace(/(<p:cNvPr id=")\d+/g, (_, a) => a + ++id)
    zip.file(`ppt/slides/slide${n}.xml`, xml)
    zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, rels.replace('</Relationships>', pag.rels.join('') + '</Relationships>'))
    if (n === 1) return
    tipos = tipos.replace('</Types>', `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`)
    presRels = presRels.replace('</Relationships>', `<Relationship Id="rIdHoja${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${n}.xml"/></Relationships>`)
    pres = pres.replace('</p:sldIdLst>', `<p:sldId id="${5000 + n}" r:id="rIdHoja${n}"/></p:sldIdLst>`)
  })
  zip.file('[Content_Types].xml', tipos); zip.file('ppt/presentation.xml', pres); zip.file('ppt/_rels/presentation.xml.rels', presRels)
  return { zip, paginas: paginas.length }
}
