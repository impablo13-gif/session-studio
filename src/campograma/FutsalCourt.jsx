import { BASE_W, BASE_H, PISTA_NOIA as N } from './courtGeometry.js'
import pista from './club/pista.jpg'
import noia from './assets/court-horizontal.jpg'

// Fondo del campograma: la pista del club (la de las fotos de las tareas) o, si se elige, la del escudo.
export function CourtMarkings({ orientation = 'horizontal', fondo }) {
  return (
    <g transform={orientation === 'vertical' ? `translate(0,${BASE_W}) rotate(-90)` : undefined}>
      {fondo === 'noia' ? (
        <>
          <rect width={BASE_W} height={BASE_H} fill={N.borde} />
          <image href={noia} x={N.x} y={N.y} width={N.w} height={N.h} preserveAspectRatio="none" />
        </>
      ) : (
        <image href={pista} width={BASE_W} height={BASE_H} preserveAspectRatio="none" />
      )}
    </g>
  )
}
