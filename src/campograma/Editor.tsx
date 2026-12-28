import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import PitchCanvas from './PitchCanvas.jsx'
import ElementPalette from './ElementPalette.jsx'
import Inspector from './Inspector.jsx'
import { emptyDiagram } from './diagramModel.js'
import { aPistaClub, cambiarEspacio, getCourtGeometry, seVe } from './courtGeometry.js'
import { svgAPng } from './render'
import { anadirPosicion, cambiarEnPosicion, enPosicion, MAX_POS, nPos, quitarPosicion } from './movimiento'
import { Reproductor } from './Reproductor'
import './campo.css'
import { useEscape } from '../useEscape'

/** Editor modal de esquema táctico. Devuelve el diagrama (JSON editable) y su PNG. */
export default function EditorCampograma({ inicial, referencia, onGuardar, onCerrar }: { inicial?: any; referencia?: string | null; onGuardar: (d: any, png: string) => void; onCerrar: () => void }) {
  const [diagram, setDiagram] = useState<any>(() => aPistaClub(inicial) ?? emptyDiagram())
  const [tool, setTool] = useState('select'); const [color, setColor] = useState('naranja'); const [sel, setSel] = useState<any>(null)
  const [msg, setMsg] = useState(''); const wrap = useRef<HTMLDivElement>(null)
  useEscape(() => { if (confirm('¿Cerrar sin guardar el esquema?')) onCerrar() })
  const [pos, setPos] = useState(0), [ver, setVer] = useState(false), n = nPos(diagram), vista = enPosicion(diagram, pos), fuera = vista.elements.filter((e: any) => !seVe(vista, e)).length
  const cambiar = (p: any) => setDiagram((d: any) => cambiarEnPosicion(d, pos, p))
  const guardar = async () => {
    // La imagen de la tarea es siempre la posición 1, sin selección.
    flushSync(() => { setVer(false); setPos(0); setSel(null) })
    const svg = wrap.current?.querySelector('svg.pitch-svg') as SVGSVGElement | null
    if (!svg) return setMsg('No se encontró el esquema')
    try { setMsg('Generando imagen…'); onGuardar(diagram, await svgAPng(svg)) } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const vaciar = () => { if (confirm('¿Vaciar el esquema? Se pierden elementos, flechas y zonas.')) { setDiagram((d: any) => ({ ...d, elements: [], arrows: [], zones: [], fotogramas: undefined })); setPos(0); setVer(false); setSel(null) } }
  return (
    <div className="campo fixed inset-0 z-40 flex flex-col bg-papel" role="dialog" aria-modal="true" aria-label="Editor de esquema">
      <header className="flex flex-wrap items-center gap-2 border-b border-linea bg-hoja px-4 py-2">
        <b className="mr-2">Esquema táctico</b>
        <label className="text-sm">Orientación <select className="input !inline-block !w-auto py-1" value={diagram.orientation} onChange={e => setDiagram((d: any) => cambiarEspacio(d, { orientation: e.target.value }))}><option value="horizontal">horizontal</option><option value="vertical">vertical</option></select></label>
        <label className="text-sm">Pista <select className="input !inline-block !w-auto py-1" value={diagram.fondo ?? 'club'} onChange={e => cambiar({ fondo: e.target.value })}><option value="club">madera clara (club)</option><option value="noia">con escudo</option></select></label>
        <label className="text-sm">Espacio <select className="input !inline-block !w-auto py-1" value={diagram.half} onChange={e => setDiagram((d: any) => cambiarEspacio(d, { half: e.target.value }))}><option value="completa">pista completa</option><option value="izquierda">medio campo izq.</option><option value="derecha">medio campo der.</option></select></label>
        <span className="text-xs text-suave" role="status">{msg || (fuera > 0 && `${fuera} ${fuera === 1 ? 'pieza queda' : 'piezas quedan'} en la otra mitad`)}</span>
        <div className="ml-auto flex gap-2"><button className="btn" onClick={onCerrar}>Cancelar</button><button className="btn btn-p" onClick={guardar}>Guardar esquema</button></div>
      </header>
      <div className="flex-1 overflow-auto p-3">
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-sm" role="group" aria-label="Posiciones del movimiento"><span className="text-suave">Posición</span>
          {Array.from({ length: n }, (_, i) => <button key={i} className={'btn ' + (pos === i && !ver ? 'btn-p' : '')} aria-pressed={pos === i && !ver} onClick={() => { setVer(false); setPos(i) }}>{i + 1}</button>)}
          {n < MAX_POS && <button className="btn" disabled={!diagram.elements.length} onClick={() => { setDiagram(anadirPosicion); setVer(false); setPos(n) }}>+ Posición</button>}
          {n > 1 && <button className="btn" aria-pressed={ver} onClick={() => { setSel(null); setVer(!ver) }}>{ver ? '■ Parar' : '▶ Ver movimiento'}</button>}
          {pos > 0 && !ver && <button className="btn text-peligro" onClick={() => { setDiagram((d: any) => quitarPosicion(d, pos)); setPos(pos - 1) }}>Quitar la {pos + 1}</button>}
          <span className="text-xs text-suave">{pos > 0 ? 'Arrastra cada ficha a donde llega.' : n === 1 ? 'Añade una posición para animar el dibujo.' : ''}</span></div>
        {referencia && <details className="mb-2 text-xs text-suave"><summary className="cursor-pointer">Ver esquema original importado (referencia)</summary><img src={referencia} alt="Esquema original" className="mt-1 max-h-64 rounded border border-linea" /></details>}
        <div className="editor-layout">
          <ElementPalette tool={tool} setTool={setTool} activeColor={color} setActiveColor={setColor} onClearAll={vaciar} />
          <div ref={wrap} style={{ width: '100%', maxWidth: `calc((100vh - 150px) * ${getCourtGeometry(diagram.orientation, diagram.half).aspect})`, justifySelf: 'center' }}>{ver ? <Reproductor diagram={diagram} alto="70vh" /> : <PitchCanvas diagram={vista} onChange={cambiar} tool={tool} setTool={setTool} activeColor={color} selection={sel} onSelectionChange={setSel} />}</div>
          <Inspector diagram={vista} onChange={cambiar} selection={sel} onSelectionChange={setSel} />
        </div>
      </div>
    </div>)
}
