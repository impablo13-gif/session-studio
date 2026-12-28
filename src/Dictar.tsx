import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { avisar } from './toast'

const Voz = typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
export const anexar = (antes: string | undefined, nuevo: string) => [antes?.trim(), nuevo.trim()].filter(Boolean).join(' ')

/** Dictado del navegador. Donde no existe no se muestra: queda el micrófono del teclado del móvil. */
export default function Dictar({ onTexto, className = '' }: { onTexto: (t: string) => void; className?: string }) {
  const [oye, setOye] = useState(false), rec = useRef<any>(null), cb = useRef(onTexto); cb.current = onTexto
  // stop() entrega lo último que se dijo aunque ya se haya pasado a otra tarea: va a la nota de la anterior.
  useEffect(() => () => rec.current?.stop(), [])
  if (!Voz) return null
  const empezar = () => {
    const r = new Voz(); r.lang = 'es-ES'
    r.onresult = (e: any) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) cb.current(e.results[i][0].transcript) }
    r.onerror = (e: any) => { if (e.error !== 'aborted') avisar(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'El navegador no tiene permiso para usar el micrófono.' : e.error === 'network' ? 'El dictado necesita conexión.' : e.error === 'no-speech' ? 'No se ha oído nada.' : 'No se ha podido dictar.') }
    r.onend = () => { rec.current = null; setOye(false) }
    try { r.start(); rec.current = r; setOye(true) } catch { avisar('No se ha podido dictar.') }
  }
  return <button type="button" className={'btn ' + className} aria-pressed={oye} title="El navegador puede enviar la voz a su servicio para convertirla en texto" onClick={() => (oye ? rec.current?.stop() : empezar())}>{oye ? <><Square size={17} aria-hidden />Escuchando… parar</> : <><Mic size={17} aria-hidden />Dictar</>}</button>
}
