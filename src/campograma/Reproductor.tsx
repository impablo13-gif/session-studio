import { useEffect, useState, type ReactNode } from 'react'
import PitchCanvas from './PitchCanvas.jsx'
import { getCourtGeometry } from './courtGeometry.js'
import { enInstante, tieneMovimiento } from './movimiento'

const nada = () => {}
/** Reproduce en bucle las posiciones del campograma. */
export function Reproductor({ diagram, alto = '45vh' }: { diagram: any; alto?: string }) {
  const [ms, setMs] = useState(0)
  useEffect(() => { let h = 0; const t0 = performance.now(), f = (t: number) => { setMs(Math.max(0, t - t0)); h = requestAnimationFrame(f) }; h = requestAnimationFrame(f); return () => cancelAnimationFrame(h) }, [diagram])
  return <div role="img" aria-label="Movimiento de los jugadores" className="pointer-events-none mx-auto w-full" style={{ maxWidth: `calc(${alto} * ${getCourtGeometry(diagram.orientation, diagram.half).aspect})` }}>
    <PitchCanvas diagram={enInstante(diagram, ms)} onChange={nada} tool="select" setTool={nada} activeColor="rojo" selection={null} onSelectionChange={nada} /></div>
}
/** Envuelve la imagen del esquema: si tiene varias posiciones, añade el botón para ver el movimiento. */
export default function ConMovimiento({ campograma, children }: { campograma?: any; children: ReactNode }) {
  const [ver, setVer] = useState(false)
  if (!tieneMovimiento(campograma)) return <>{children}</>
  return <div className="space-y-2">{ver ? <Reproductor diagram={campograma} /> : children}<button className="btn" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? '■ Parar' : '▶ Ver movimiento'}</button></div>
}
