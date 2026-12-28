// Fichas y material del modelo del club (PNG/JPG de «Campograma.pptx»).
import naranja from './club/j-naranja.png'
import rojo from './club/j-rojo.png'
import azul from './club/j-azul.png'
import negro from './club/j-negro.png'
import amarillo from './club/j-amarillo.png'
import verde from './club/j-verde.png'
import balon from './club/balon.png'
import cono from './club/cono.jpg'
import porteria from './club/porteria.jpg'

export const URLS = { naranja, rojo, azul, negro, amarillo, verde, balon, cono, porteria }
/** Ficha: tamaño (pulgadas) y hacia dónde miran los brazos en el PNG original (0 = arriba, horario). */
export const FICHAS = { naranja: [.333, .222, 180], rojo: [.222, .342, 270], azul: [.305, .323, 135], negro: [.222, .333, 90], amarillo: [.222, .342, 270], verde: [.323, .286, 315] }
export const FICHA_DE = { rojo: 'rojo', granate: 'naranja', azul: 'azul', blanco: 'amarillo', gris: 'verde', negro: 'negro', naranja: 'naranja', amarillo: 'amarillo', verde: 'verde' }
/** Diámetro del balón en pulgadas; en pantalla y en las hojas se dibuja blanco con borde negro, porque el PNG del club se pierde sobre el parqué. */
export const BALON = .2
/** Unidades del editor por pulgada de la diapositiva. */
export const PULGADA = 356.75 / 8.903
