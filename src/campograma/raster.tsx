import { createRoot } from 'react-dom/client'
import PitchCanvas from './PitchCanvas.jsx'
import { svgAPng } from './render'
import { aPistaClub } from './courtGeometry.js'
import './campo.css'
/** Dibuja un diagrama fuera de pantalla y devuelve su PNG (data URL). */
export async function rasterizarDiagrama(diagram: any): Promise<string> {
  const host = document.createElement('div'); host.setAttribute('aria-hidden', 'true'); host.style.cssText = 'position:fixed;left:-9999px;top:0;width:900px'; document.body.appendChild(host)
  const root = createRoot(host)
  try {
    root.render(<PitchCanvas diagram={aPistaClub(diagram)} onChange={() => {}} tool="select" setTool={() => {}} activeColor="rojo" selection={null} onSelectionChange={() => {}} />)
    for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 100)); const svg = host.querySelector('svg.pitch-svg') as SVGSVGElement | null; if (svg) return await svgAPng(svg) }
    throw new Error('No se pudo dibujar el esquema')
  } finally { root.unmount(); host.remove() }
}
