import { useRef, useState } from 'react'
import PitchCanvas from './PitchCanvas.jsx'
import ElementPalette from './ElementPalette.jsx'
import Inspector from './Inspector.jsx'
import { emptyDiagram } from './diagramModel.js'
import { aPistaClub } from './courtGeometry.js'
import { svgAPng } from './render'
import './campo.css'
import { useEscape } from '../useEscape'

/** Editor modal de esquema táctico. Devuelve el diagrama (JSON editable) y su PNG. */
export default function EditorCampograma({ inicial, referencia, onGuardar, onCerrar }: { inicial?: any; referencia?: string | null; onGuardar: (d: any, png: string) => void; onCerrar: () => void }) {
  const [diagram, setDiagram] = useState<any>(() => aPistaClub(inicial) ?? emptyDiagram())
  const [tool, setTool] = useState('select'); const [color, setColor] = useState('rojo'); const [sel, setSel] = useState<any>(null)
  const [msg, setMsg] = useState(''); const wrap = useRef<HTMLDivElement>(null)
  useEscape(() => { if (confirm('¿Cerrar sin guardar el esquema?')) onCerrar() })
  const cambiar = (p: any) => setDiagram((d: any) => ({ ...d, ...p }))
  const guardar = async () => {
    const svg = wrap.current?.querySelector('svg.pitch-svg') as SVGSVGElement | null
    if (!svg) return setMsg('No se encontró el esquema')
    try { setMsg('Generando imagen…'); onGuardar(diagram, await svgAPng(svg)) } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const vaciar = () => { if (confirm('¿Vaciar el esquema? Se pierden elementos, flechas y zonas.')) { cambiar({ elements: [], arrows: [], zones: [] }); setSel(null) } }
  return (
    <div className="campo fixed inset-0 z-40 flex flex-col bg-papel" role="dialog" aria-modal="true" aria-label="Editor de esquema">
      <header className="flex flex-wrap items-center gap-2 border-b border-linea bg-hoja px-4 py-2">
        <b className="mr-2">Esquema táctico</b>
        <label className="text-sm">Orientación <select className="input !inline-block !w-auto py-1" value={diagram.orientation} onChange={e => cambiar({ orientation: e.target.value })}><option value="horizontal">horizontal</option><option value="vertical">vertical</option></select></label>
        <label className="text-sm">Pista <select className="input !inline-block !w-auto py-1" value={diagram.fondo ?? 'club'} onChange={e => cambiar({ fondo: e.target.value })}><option value="club">madera clara (club)</option><option value="noia">con escudo</option></select></label>
        <label className="text-sm">Espacio <select className="input !inline-block !w-auto py-1" value={diagram.half} onChange={e => cambiar({ half: e.target.value })}><option value="completa">pista completa</option><option value="izquierda">medio campo izq.</option><option value="derecha">medio campo der.</option></select></label>
        <span className="text-xs text-suave" role="status">{msg}</span>
        <div className="ml-auto flex gap-2"><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn btn-p" onClick={guardar}>Guardar esquema</button></div>
      </header>
      <div className="flex-1 overflow-auto p-3">
        {referencia && <details className="mb-2 text-xs text-suave"><summary className="cursor-pointer">Ver esquema original importado (referencia)</summary><img src={referencia} alt="Esquema original" className="mt-1 max-h-64 rounded border border-linea" /></details>}
        <div className="editor-layout">
          <ElementPalette tool={tool} setTool={setTool} activeColor={color} setActiveColor={setColor} onClearAll={vaciar} />
          <div ref={wrap} style={diagram.orientation === 'vertical' && diagram.half === 'completa' ? { width: '100%', maxWidth: 'calc((100vh - 150px) / 2)', justifySelf: 'center' } : undefined}><PitchCanvas diagram={diagram} onChange={cambiar} tool={tool} setTool={setTool} activeColor={color} selection={sel} onSelectionChange={setSel} /></div>
          <Inspector diagram={diagram} onChange={cambiar} selection={sel} onSelectionChange={setSel} />
        </div>
      </div>
    </div>)
}
