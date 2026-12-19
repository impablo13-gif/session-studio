import { useEffect, useRef, useState } from 'react'
import { useFocusTrap } from './useFocusTrap'

/** Imagen que se abre grande con zoom al pulsarla. */
export default function ImagenAmpliable({ src, alt = '', className = '' }: { src: string; alt?: string; className?: string }) {
  const [abierta, setA] = useState(false)
  return <>
    <img src={src} alt={alt} loading="lazy" className={className + ' cursor-zoom-in'} role="button" tabIndex={0} title="Pulsa para ampliar" onClick={e => { e.stopPropagation(); setA(true) }} onKeyDown={e => e.key === 'Enter' && setA(true)} />
    {abierta && <Visor src={src} alt={alt} onClose={() => setA(false)} />}
  </>
}
function Visor({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [z, setZ] = useState(1), ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref)
  // Escape cierra solo el visor (si no, cerraría también la ficha que hay debajo).
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, [onClose])
  return (
    <div ref={ref} className="fixed inset-0 z-[70] flex flex-col bg-black/90" role="dialog" aria-modal="true" aria-label="Imagen ampliada" onClick={e => e.stopPropagation()}>
      <div className="flex items-center gap-2 p-3 text-white"><button className="btn" onClick={() => setZ(Math.max(1, z - 0.5))} aria-label="Reducir">−</button><span className="w-12 text-center text-sm">{Math.round(z * 100)}%</span><button className="btn" onClick={() => setZ(Math.min(4, z + 0.5))} aria-label="Ampliar">+</button><button className="btn ml-auto" onClick={onClose}>Cerrar</button></div>
      <div className="min-h-0 flex-1 overflow-auto p-3" onClick={() => z === 1 && onClose()}><img src={src} alt={alt} className="mx-auto max-w-none rounded" style={{ width: `min(${z * 96}vw, ${z * 1100}px)` }} /></div>
    </div>)
}
