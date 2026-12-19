import { useEffect, type RefObject } from 'react'
/** Mantiene el foco dentro de un diálogo y lo devuelve al elemento anterior al cerrarlo. */
export function useFocusTrap(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const foc = () => { const el = ref.current; return Array.from(el?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])') ?? []).filter(x => x.offsetParent !== null) }
    const t0 = setTimeout(() => { const el = ref.current; if (el && !el.contains(document.activeElement)) foc()[0]?.focus() }, 60)
    const k = (e: KeyboardEvent) => {
      const el = ref.current; if (e.key !== 'Tab' || !el) return; const f = foc(); if (!f.length) return
      const a = document.activeElement; if (e.shiftKey && (a === f[0] || !el.contains(a))) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && (a === f[f.length - 1] || !el.contains(a))) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', k); return () => { clearTimeout(t0); document.removeEventListener('keydown', k); prev?.focus?.() }
  }, [ref])
}
