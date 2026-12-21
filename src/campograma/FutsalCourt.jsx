import { BASE_W, BASE_H } from './courtGeometry.js'
import pista from './club/pista.jpg'

// Fondo del campograma: la pista del club, la misma de las fotos de las tareas.
export function CourtMarkings({ orientation = 'horizontal' }) {
  return <image href={pista} width={BASE_W} height={BASE_H} preserveAspectRatio="none"
    transform={orientation === 'vertical' ? `translate(0,${BASE_W}) rotate(-90)` : undefined} />
}
