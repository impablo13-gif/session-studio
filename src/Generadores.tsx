import { useState } from 'react'
import DesdeFoto from './DesdeFoto'
import Generador from './Generador'
import GeneradorSesion from './GeneradorSesion'
import { puedoSalir } from './cambios'
export type Pestana = 'foto' | 'json' | 'sesion' | 'tarea'
export default function Generadores({ onAbrirSesion, inicial = 'sesion' }: { onAbrirSesion: (id: string) => void; inicial?: Pestana }) {
  const [t, setT] = useState<Pestana>(inicial)
  return (
    <div className="flex h-full flex-col"><div className="flex gap-1 overflow-x-auto border-b border-linea bg-hoja px-4 pt-2 no-print">{([['foto', 'Desde una foto'], ['json', 'Pegar JSON'], ['sesion', 'Sesión'], ['tarea', 'Tarea']] as const).map(([k, l]) => <button key={k} onClick={() => k !== t && puedoSalir() && setT(k)} className={'shrink-0 rounded-t-md border-b-2 px-3 py-1.5 text-sm ' + (t === k ? 'border-acento font-semibold' : 'border-transparent text-suave')}>{l}</button>)}</div>
      <div className="min-h-0 flex-1">{t === 'foto' || t === 'json' ? <DesdeFoto key={t} json={t === 'json'} onAbrir={onAbrirSesion} /> : t === 'sesion' ? <GeneradorSesion onAbrir={onAbrirSesion} /> : <Generador />}</div></div>)
}
