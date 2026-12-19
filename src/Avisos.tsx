import { useEffect, useState } from 'react'
import { quitar, suscribir, type Aviso } from './toast'

export default function Avisos() {
  const [l, setL] = useState<Aviso[]>([])
  useEffect(() => suscribir(setL), [])
  return (
    <div className="no-print fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2 md:bottom-5" role="status" aria-live="polite">
      {l.map(a => (
        <div key={a.id} className="flex items-center gap-3 rounded-xl bg-pizarra px-4 py-2.5 text-sm text-white shadow-lg">
          <span>{a.texto}</span>
          {a.deshacer && <button className="rounded-md px-2 py-0.5 font-semibold text-balon hover:bg-white/10" onClick={async () => { quitar(a.id); await a.deshacer!() }}>Deshacer</button>}
          <button className="text-white/60 hover:text-white" onClick={() => quitar(a.id)} aria-label="Cerrar aviso">✕</button>
        </div>))}
    </div>)
}
