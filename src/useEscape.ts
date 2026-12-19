import { useEffect, useRef } from 'react'
// Pila global: Escape solo cierra lo último que se abrió (si no, cerraría a la vez el diálogo y la pantalla de debajo).
const pila: (() => void)[] = []; let oyente = false
/** Cierra paneles y diálogos con la tecla Escape. */
export function useEscape(cb: () => void) {
  const ref = useRef(cb); ref.current = cb
  useEffect(() => {
    const f = () => ref.current(); pila.push(f)
    if (!oyente) { oyente = true; window.addEventListener('keydown', e => { if (e.key === 'Escape' && pila.length) { e.stopPropagation(); pila[pila.length - 1]() } }) }
    return () => { pila.splice(pila.indexOf(f), 1) }
  }, [])
}
