import { useState } from 'react'
import type { Sesion } from './db'
import { aplicarRecorte, minutosCon, minutosPausas, proponerRecorte, valorActual, type Recorte } from './recorte'

/** Hay menos tiempo del previsto: propone un recorte por tarea, que se puede retocar antes de aplicarlo. */
export default function AjustarTiempo({ s, onCambiar, onCerrar }: { s: Sesion; onCambiar: (fn: (d: Sesion) => void) => void; onCerrar: () => void }) {
  const [hay, setHay] = useState(''), [r, setR] = useState<Recorte>({})
  const ts = s.bloques.flatMap(b => b.tareas).filter(t => valorActual(t) > 0), disp = +hay
  const val = (uid: string, v: number) => r[uid] ?? v, queda = ts.reduce((a, t) => a + minutosCon(t, val(t.uid, valorActual(t))), 0) + minutosPausas(s), dif = queda - disp
  return (
    <section className="mt-3 space-y-3 rounded-xl border border-linea bg-papel p-3 text-sm" aria-label="Ajustar al tiempo disponible">
      <div className="flex flex-wrap items-center gap-2"><label className="font-semibold">Minutos de pista que hay <input type="number" inputMode="numeric" min={1} autoFocus className="input ml-1 !inline-block !w-20" value={hay} onChange={e => { setHay(e.target.value); setR(+e.target.value > 0 ? proponerRecorte(s, +e.target.value) : {}) }} /></label><button className="btn ml-auto" onClick={onCerrar}>Cancelar</button></div>
      {disp > 0 && <>
        <ul className="space-y-1">{ts.map(t => { const a = valorActual(t), v = val(t.uid, a); return <li key={t.uid} className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate">{t.snapshot.nombre || '(sin nombre)'}</span>
          <span className="shrink-0 text-suave">{minutosCon(t, a)}' →</span><input type="number" inputMode="numeric" min={t.series ? 1 : 0} className={'input !w-16 shrink-0 py-1 ' + (v !== a ? 'font-bold' : '')} aria-label={`${t.series ? 'Series' : 'Minutos'} de ${t.snapshot.nombre || 'la tarea'}`} value={v} onChange={e => setR({ ...r, [t.uid]: Math.max(t.series ? 1 : 0, Math.floor(+e.target.value)) })} /><span className="w-16 shrink-0 text-xs text-suave">{t.series ? `series (${minutosCon(t, v)}')` : 'min'}</span></li> })}</ul>
        <p role="status" className={dif > 0 ? 'text-aviso' : 'text-ok'}>Quedaría en <b>{queda} min</b>{minutosPausas(s) > 0 && `, con ${minutosPausas(s)} de pausas`}. {dif > 0 ? `Aún sobran ${dif}: baja más alguna tarea o quítala.` : dif < 0 ? `Sobran ${-dif} min libres.` : 'Justo lo que hay.'}</p>
        <button className="btn btn-p" onClick={() => { onCambiar(d => { aplicarRecorte(d, r); d.duracionPrevista = disp }); onCerrar() }}>Aplicar</button></>}
    </section>)
}
