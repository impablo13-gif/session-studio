import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { db, type Sesion } from './db'
import { hoyISO, isoLocal } from './fecha'
import { diaPartido, sinTocar, sumarDias } from './plan'

const fechaLarga = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
const minutos = (s: Sesion) => s.bloques.reduce((a, b) => a + b.tareas.reduce((x, t) => x + (t.duracionMin ?? 0), 0), 0)

/** Calendario del mes: entrenamientos, partidos, días hasta el partido y contenidos sin trabajar. */
export default function Mes({ sesiones, onAbrir, onCrear, onTema }: { sesiones: Sesion[]; onAbrir: (id: string) => void; onCrear: (fecha: string, partido: boolean) => void; onTema: (tema: string) => void }) {
  const hoy = hoyISO()
  const [dia, setDia] = useState(hoy)
  const mes = dia.slice(0, 7), primero = mes + '-01'
  const inicio = sumarDias(primero, -((new Date(primero + 'T12:00:00').getDay() + 6) % 7))
  // 5 o 6 semanas según lo que ocupe el mes (4 en un febrero exacto).
  const semanas = Array.from({ length: 42 }, (_, i) => sumarDias(inicio, i)).filter((_, i, todos) => todos[i - (i % 7)].slice(0, 7) <= mes)
  const otroMes = (n: number) => { const d = new Date(primero + 'T12:00:00'); d.setMonth(d.getMonth() + n); setDia(isoLocal(d)) }
  const delDia = sesiones.filter(s => s.fecha === dia)
  const biblioteca = useLiveQuery(() => db.tareas.toArray(), [])
  const olvidados = biblioteca ? sinTocar(sesiones, hoy, 21, biblioteca) : []
  const md = diaPartido(sesiones, dia)
  return (
    <div className="space-y-4">
      <div className="card p-2 sm:p-3">
        <div className="mb-2 flex items-center gap-2">
          <button className="btn btn-icono" onClick={() => otroMes(-1)} aria-label="Mes anterior"><ChevronLeft size={17} aria-hidden /></button>
          <h2 className="flex-1 text-center text-xl first-letter:uppercase">{new Date(primero + 'T12:00:00').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</h2>
          <button className="btn" onClick={() => setDia(hoy)}>Hoy</button>
          <button className="btn btn-icono" onClick={() => otroMes(1)} aria-label="Mes siguiente"><ChevronRight size={17} aria-hidden /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-suave" aria-hidden>{['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => <span key={d}>{d}</span>)}</div>
        <div className="mt-1 grid grid-cols-7 gap-1">{semanas.map(d => {
          const ss = sesiones.filter(s => s.fecha === d)
          return <button key={d} onClick={() => setDia(d)} aria-pressed={d === dia} aria-label={`${fechaLarga(d)}${ss.length ? `: ${ss.map(s => s.nombre).join(', ')}` : ''}`}
            className={'flex min-h-14 min-w-0 flex-col items-stretch gap-0.5 rounded-lg border p-1 text-left ' + (d === dia ? 'border-acento ring-2 ring-acento/30' : 'border-linea') + (d.startsWith(mes) ? '' : ' opacity-40')}>
            <span className={'text-xs ' + (d === hoy ? 'font-bold text-acento' : '')}>{+d.slice(8)}</span>
            {ss.slice(0, 2).map(s => <span key={s.id} className={'marcador truncate rounded px-0.5 text-center text-sm ' + (s.intensidad === 'partido' ? 'bg-balon text-pizarra' : 'bg-pizarra text-white')}>{s.intensidad === 'partido' ? 'P' : `${minutos(s)}'`}</span>)}
          </button>
        })}</div>
      </div>
      <section className="card p-3">
        <h3 className="text-lg first-letter:uppercase">{fechaLarga(dia)}{md && <span className="ml-2 text-acento">{md}</span>}</h3>
        <ul className="mt-2 space-y-1">{delDia.map(s => <li key={s.id}><button className="btn w-full !justify-between" onClick={() => onAbrir(s.id)}><span className="truncate">{s.nombre || 'Sin nombre'}</span><span className="shrink-0 text-suave">{s.horaInicio} {s.intensidad === 'partido' ? 'partido' : `${minutos(s)} min`}</span></button></li>)}</ul>
        {!delDia.length && <p className="text-sm text-suave">Nada programado.</p>}
        <div className="mt-2 flex flex-wrap gap-2"><button className="btn btn-p" onClick={() => onCrear(dia, false)}>+ Sesión este día</button><button className="btn" onClick={() => onCrear(dia, true)}>+ Partido</button></div>
      </section>
      {olvidados.length > 0 && <section className="card p-3">
        <h3 className="text-lg">Sin trabajar en las últimas 3 semanas</h3>
        <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">{olvidados.map(o => <li key={o.tema} className="flex justify-between gap-2 border-b border-linea py-1 text-sm"><button className="min-h-9 text-left font-medium text-acento underline-offset-2 hover:underline" onClick={() => onTema(o.tema)}>{o.tema}</button><span className="text-suave">{o.ultima ? `desde ${o.ultima.split('-').reverse().join('/')}` : 'en ninguna sesión'}</span></li>)}</ul>
        <p className="mt-2 text-xs text-suave">Pulsa un contenido para ver sus tareas. Deducido del nombre, objetivos y etiquetas de cada tarea; puedes corregirlo en su ficha.</p>
      </section>}
    </div>)
}
