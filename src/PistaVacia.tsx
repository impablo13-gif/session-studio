import { useState } from 'react'
import { createPortal } from 'react-dom'
import EditorCampograma from './campograma/Editor'
import pista from './campograma/club/pista.jpg'

/** Tarea sin campograma: la pista del club en blanco; con `onGuardar`, al pulsarla se dibuja encima. */
export default function PistaVacia({ inicial, onGuardar, className = '' }: { inicial?: any; onGuardar?: (d: any, png: string) => void; className?: string }) {
  const [abierto, setA] = useState(false)
  if (!onGuardar) return <img src={pista} alt="Campograma vacío" className={className} />
  return <>
    <img src={pista} alt="Campograma vacío: pulsa para dibujar" title="Pulsa para dibujar" className={className + ' cursor-pointer'} role="button" tabIndex={0} onClick={() => setA(true)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setA(true) } }} />
    {/* Fuera del árbol: dentro heredaría el arrastre de la tarea, el texto blanco del modo pista y sus capas. */}
    {abierto && createPortal(<div className="relative z-[60]"><EditorCampograma inicial={inicial} onCerrar={() => setA(false)} onGuardar={(d, png) => { onGuardar(d, png); setA(false) }} /></div>, document.body)}
  </>
}
