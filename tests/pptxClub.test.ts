import { readFileSync, writeFileSync } from 'node:fs'
import PptxGenJS from 'pptxgenjs'
import { expect, test } from 'vitest'
import { aPistaClub, getCourtGeometry, LINEAS } from '../src/campograma/courtGeometry.js'
import { hojaClub } from '../src/campograma/fichaClub'
import { aDiapositiva, diapoClub, ondular, SLIDE, type Imagenes } from '../src/campograma/pptxClub'

const horiz = { orientation: 'horizontal', half: 'completa', pista: 'club' }
test('un esquema de la pista antigua cae en el mismo punto del campo', () => {
  for (const half of ['completa', 'izquierda', 'derecha']) for (const orientation of ['horizontal', 'vertical']) {
    const d = aPistaClub({ orientation, half, elements: [{ x: 40, y: 60 }], arrows: [], zones: [] }) as any
    const [vx, vy, vw, vh] = getCourtGeometry(orientation, half).viewBox.split(' ').map(Number)
    let X = vx + d.elements[0].x / 100 * vw, Y = vy + d.elements[0].y / 100 * vh
    if (orientation === 'vertical') [X, Y] = [400 - Y, X]
    const [x0, w0] = half === 'completa' ? [0, 400] : half === 'izquierda' ? [0, 200] : [200, 200]
    const [aX, aY] = orientation === 'vertical' ? [x0 + w0 - .6 * w0, .4 * 200] : [x0 + .4 * w0, .6 * 200]
    expect((X - LINEAS.x) / LINEAS.w).toBeCloseTo((aX - 3.75) / 392.5, 5)
    expect((Y - LINEAS.y) / LINEAS.h).toBeCloseTo((aY + 12) / 223.25, 5)
  }
})
test('el centro del editor cae en el centro de la pista', () => {
  const [x, y] = aDiapositiva(horiz, 50, 50)
  expect(x).toBeCloseTo(5.03, 1); expect(y).toBeCloseTo(3.85, 0)
  const [vx, vy] = aDiapositiva({ orientation: 'vertical', half: 'completa', pista: 'club' }, 50, 50)
  expect(vx).toBeCloseTo(x); expect(vy).toBeCloseTo(y)
})
test('la conducción ondula sin mover los extremos', () => {
  const p = ondular([[0, 0], [2, 0]])
  expect(p[0]).toEqual([0, 0]); expect(p.at(-1)).toEqual([2, 0])
  expect(Math.max(...p.map(q => Math.abs(q[1])))).toBeGreaterThan(.04)
})
test('genera el PowerPoint con fichas, trazos y herramientas', async () => {
  const f = (n: string) => `data:image/${n.endsWith('jpg') ? 'jpeg' : 'png'};base64,` + readFileSync('src/campograma/club/' + n).toString('base64')
  const im = Object.fromEntries(['pista.jpg', '../assets/court-horizontal.jpg', 'j-naranja.png', 'j-rojo.png', 'j-azul.png', 'j-negro.png', 'j-amarillo.png', 'j-verde.png', 'balon.png', 'cono.jpg', 'porteria.png'].map(n => [n.startsWith('..') ? 'noia' : n.replace(/^j-|\..*/g, ''), f(n)])) as Imagenes
  const p = new PptxGenJS(); p.defineLayout(SLIDE); p.layout = SLIDE.name
  const colores = ['rojo', 'granate', 'azul', 'blanco', 'gris', 'negro']
  diapoClub(p, im, { titulo: 'Prueba', diagrama: { ...horiz,
    elements: [...colores.map((color, i) => ({ type: 'jugador', color, x: 20 + i * 12, y: 30, rotation: 90, label: String(i + 1) })), ...['balon', 'cono', 'porteria', 'valla', 'escalera', 'maniqui', 'fitball'].map((type, i) => ({ type, color: 'azul', x: 20 + i * 12, y: 75 })), { type: 'porteriaGrande', x: 1, y: 50, color: 'negro' }],
    arrows: ['movimiento', 'pase', 'conduccion', 'tiro'].map((kind, i) => ({ kind, color: 'negro', points: [{ x: 20 + i * 18, y: 45 }, { x: 30 + i * 18, y: 65 }] })),
    zones: [{ x: 40, y: 5, w: 20, h: 15, color: 'rojo', label: 'Zona' }] } })
  diapoClub(p, im, { titulo: 'Pista vacía' })
  diapoClub(p, im, { titulo: 'Pista con escudo', diagrama: { ...horiz, fondo: 'noia', elements: [], arrows: [], zones: [] } })
  for (const [half, orientation, fondo] of [['derecha', 'horizontal'], ['izquierda', 'vertical', 'noia']]) diapoClub(p, im, { titulo: 'Media pista', diagrama: { pista: 'club', half, orientation, fondo,
    elements: [{ type: 'portero', color: 'negro', x: orientation === 'vertical' ? 50 : 84, y: orientation === 'vertical' ? 84 : 50, rotation: orientation === 'vertical' ? 0 : 270 }, { type: 'jugador', color: 'naranja', x: 40, y: 40, rotation: 90 }, { type: 'balon', x: 46, y: 40 }], arrows: [{ kind: 'pase', color: 'azul', points: [{ x: 40, y: 40 }, { x: 60, y: 60 }] }], zones: [] } })
  const buf = await p.write({ outputType: 'nodebuffer' }) as Buffer
  if (process.env.MUESTRA) writeFileSync(process.env.MUESTRA, buf)
  expect(buf.length).toBeGreaterThan(100_000)
})

test('las hojas del club salen de sus plantillas, con cada tarea agrupada y su campograma', async () => {
  const pista = 'data:image/jpeg;base64,' + readFileSync('src/campograma/club/pista.jpg').toString('base64')
  const img = { url: 'data:image/png;base64,' + readFileSync(process.env.IMG ?? 'src/campograma/club/balon.png').toString('base64'), w: 393, h: 207 }
  const t = (parte: string, nombre: string, imagen?: typeof img) => ({ parte, nombre, min: 12, texto: 'Juego libre & <dos> toques.\nSegunda línea.', objetivos: 'defensa de conexiones', imagen })
  const tareas = [t('Calentamiento', 'Rondo', img), ...[1, 2, 3, 4, 5].map(i => t('Parte principal', `3 vs 3 (${i})`, i === 5 ? undefined : img))]
  const cab = { nombre: 'Sesión 12', fecha: '21/12/2026', hora: '10:30', lugar: 'Agustín Mouris', jugadores: 'Jugadores disponibles: 11 + 3' }
  for (const [plantilla, c, paginas, salida] of [['hoja-tarea', undefined, 6, process.env.HT], ['hoja-sesion', cab, 3, process.env.HS]] as const) {
    const r = await hojaClub(readFileSync(`src/campograma/club/${plantilla}.pptx`), tareas, pista, c)
    expect(r.paginas).toBe(paginas)
    const xml = await r.zip.file('ppt/slides/slide1.xml')!.async('string')
    expect(xml).not.toContain('{{'); expect(xml).toContain('name="Tarea"'); expect(xml).toContain('&lt;dos&gt;')
    if (salida) writeFileSync(salida, await r.zip.generateAsync({ type: 'nodebuffer' }))
  }
})
