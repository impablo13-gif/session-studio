import { useState } from 'react'
import Generador from './Generador'
import GeneradorSesion from './GeneradorSesion'
export default function Generadores({ onAbrirSesion }: { onAbrirSesion: (id: string) => void }) {
  const [t, setT] = useState<'sesion' | 'tarea'>('sesion')
  return (
    <div className="flex h-full flex-col"><div className="flex gap-1 border-b border-linea bg-hoja px-4 pt-2 no-print">{([['sesion', 'Sesión'], ['tarea', 'Tarea']] as const).map(([k, l]) => <button key={k} onClick={() => setT(k)} className={'rounded-t-md border-b-2 px-3 py-1.5 text-sm ' + (t === k ? 'border-acento font-semibold' : 'border-transparent text-suave')}>{l}</button>)}</div>
      <div className="min-h-0 flex-1">{t === 'sesion' ? <GeneradorSesion onAbrir={onAbrirSesion} /> : <Generador />}</div></div>)
}
