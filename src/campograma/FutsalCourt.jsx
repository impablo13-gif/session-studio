import { BASE_W, BASE_H, getCourtGeometry } from './courtGeometry.js'
import courtHorizontal from './assets/court-horizontal.jpg'
import courtVertical from './assets/court-vertical.jpg'

// Fondo fijo del campograma: la fotografía/render oficial de la pista del
// club (Campograma.pptx), en sus dos versiones ya maquetadas por el club
// (horizontal y vertical) — no se recorta ni se gira por software, cada
// orientación usa su propia imagen para que el escudo y las líneas salgan
// siempre nítidos. "half" simplemente recorta la vista (el <svg> exterior
// ya define el viewBox recortado); la imagen se coloca siempre a tamaño
// completo y el propio viewBox se encarga de mostrar solo esa mitad.
export function CourtMarkings({ orientation = 'horizontal' }) {
  if (orientation === 'vertical') {
    return (
      <image
        href={courtVertical}
        x={0}
        y={0}
        width={BASE_H}
        height={BASE_W}
        preserveAspectRatio="xMidYMid slice"
      />
    )
  }
  return (
    <image
      href={courtHorizontal}
      x={0}
      y={0}
      width={BASE_W}
      height={BASE_H}
      preserveAspectRatio="xMidYMid slice"
    />
  )
}

export default function FutsalCourt({ orientation = 'horizontal', half = 'completa' }) {
  const { viewBox, aspect } = getCourtGeometry(orientation, half)
  return (
    <svg
      className="court-svg"
      viewBox={viewBox}
      style={{ aspectRatio: aspect, width: '100%', height: 'auto', display: 'block' }}
      preserveAspectRatio="none"
    >
      <CourtMarkings orientation={orientation} half={half} />
    </svg>
  )
}
