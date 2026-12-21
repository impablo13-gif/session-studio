import { Fragment, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, nuevaTarea, type Tarea } from './db'
import { buscar, formato, nFiltros, sinFiltros, type Filtros } from './search'
import Ficha from './Ficha'
import { bandaSeccion, nombreSeccion, numSesion, ordenSeccion, SECCIONES } from './seccion'
import Revision from './Revision'
import { diasDesde, ordenValoracion, usoPorTarea } from './plan'

type Vista = 'tarjetas' | 'lista' | 'compacta'
const toggle = (a: string[], v: string) => (a.includes(v) ? a.filter(x => x !== v) : [...a, v])

function Grupo({ titulo, opciones, sel, onT }: { titulo: string; opciones: [string, number][]; sel: string[]; onT: (v: string) => void }) {
  if (!opciones.length) return null
  return <div><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-suave">{titulo}</h4>
    <div className="flex flex-wrap gap-1.5">{opciones.map(([v, n]) => <button key={v} className={'chip ' + (sel.includes(v) ? 'chip-on' : '')} onClick={() => onT(v)}>{v.replace(/_/g, ' ')} <span className="ml-1 opacity-60">{n}</span></button>)}</div></div>
}
const cuenta = (xs: string[]) => Object.entries(xs.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])

export default function Biblioteca() {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [f, setF] = useState<Filtros>(sinFiltros)
  const [vista, setVista] = useState<Vista>(() => (localStorage.getItem('ss.vista') as Vista) || 'tarjetas')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [panel, setPanel] = useState(false)
  const [revisando, setRevisando] = useState(false)
  const pend = todas.filter(t => !t.archivada && !['revisada', 'duplicada', 'manual'].includes(t.estado)).length
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), []) ?? []
  const usos = useMemo(() => usoPorTarea(sesiones), [sesiones])
  const [sinUsar, setSinUsar] = useState(false)
  const res = useMemo(() => buscar(todas, f).filter(t => { if (!sinUsar) return true; const u = usos.get(t.id); return !u || diasDesde(u.ultima) > 30 }).sort((a, b) => (f.q ? 0 : ordenValoracion(usos.get(a.id)?.valoracion) - ordenValoracion(usos.get(b.id)?.valoracion))), [todas, f, sinUsar, usos])
  const base = todas.filter(t => !t.archivada && t.estado !== 'duplicada')
  const set = (p: Partial<Filtros>) => setF({ ...f, ...p })
  const nf = nFiltros(f)
  const crear = async () => { const t = nuevaTarea({ nombre: 'Nueva tarea' }); await db.tareas.add(t); setAbierta(t.id) }

  const filtros = (
    <div className="space-y-5">
      <Grupo titulo="Formato (por el nombre)" opciones={cuenta(base.map(formato).filter(Boolean)).slice(0, 12)} sel={f.formatos} onT={v => set({ formatos: toggle(f.formatos, v) })} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-suave">Material<input className="input mt-1 w-full font-normal normal-case" placeholder="conos, petos…" value={f.material} onChange={e => set({ material: e.target.value })} /></label>
        <label className="text-xs font-semibold uppercase tracking-wide text-suave">Jugadores hoy<input type="number" min={1} className="input mt-1 w-full font-normal normal-case" placeholder="nº" value={f.jugMax ?? ''} onChange={e => set({ jugMax: e.target.value === '' ? null : +e.target.value })} /></label>
      </div>
      <Grupo titulo="Etiquetas" opciones={cuenta(todas.flatMap(t => t.etiquetas))} sel={f.etiquetas} onT={v => set({ etiquetas: toggle(f.etiquetas, v) })} />
      <Grupo titulo="Estado de revisión" opciones={cuenta(todas.map(t => t.estado))} sel={f.estados} onT={v => set({ estados: toggle(f.estados, v) })} />
      <div><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-suave">Duración (min)</h4>
        <div className="flex items-center gap-2"><input type="number" className="input w-20" placeholder="mín" aria-label="Duración mínima en minutos" value={f.durMin ?? ''} onChange={e => set({ durMin: e.target.value === '' ? null : +e.target.value })} />–
          <input type="number" className="input w-20" placeholder="máx" aria-label="Duración máxima en minutos" value={f.durMax ?? ''} onChange={e => set({ durMax: e.target.value === '' ? null : +e.target.value })} /></div></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sinUsar} onChange={e => setSinUsar(e.target.checked)} />No usadas en los últimos 30 días</label>
      {([['soloGrafico', 'Solo con esquema'], ['soloFav', 'Solo favoritas'], ['verDuplicadas', 'Incluir duplicadas'], ['verArchivadas', 'Incluir archivadas']] as const).map(([k, l]) =>
        <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f[k]} onChange={e => set({ [k]: e.target.checked })} />{l}</label>)}
      <button className="btn w-full" disabled={!nf && !f.q} onClick={() => setF(sinFiltros)}>Limpiar filtros{nf ? ` (${nf})` : ''}</button>
    </div>)

  const titulo = (t: Tarea) => t.nombre || `Sin nombre · ${(t.seccion || 'tarea').toLowerCase()}`
  // Sin búsqueda: agrupadas por parte de la sesión y, dentro, por sesión (la más reciente primero).
  const una = f.secciones.length === 1
  const grupos = f.q ? [{ sec: null as string | null, total: res.length, lista: res.slice(0, 200) }]
    : [...new Set(res.map(t => t.seccion))].sort((a, b) => ordenSeccion(a) - ordenSeccion(b)).map(sec => {
      const todasSec = res.filter(t => t.seccion === sec).sort((a, b) => numSesion(b.procedencia) - numSesion(a.procedencia))
      return { sec, total: todasSec.length, lista: todasSec.slice(0, una ? 300 : 60) }
    })
  const origen = (t: Tarea) => numSesion(t.procedencia) ? `Sesión ${numSesion(t.procedencia)}${t.procedencia?.fecha ? ' · ' + t.procedencia.fecha : ''}` : ''

  return (
    <div className="flex h-full">
      <aside className="hidden w-72 shrink-0 overflow-y-auto border-r border-linea p-4 lg:block">{filtros}</aside>
      {panel && <div className="fixed inset-0 z-20 overflow-y-auto bg-hoja p-4 lg:hidden"><div className="mb-3 flex justify-between"><b>Filtros</b><button className="btn" onClick={() => setPanel(false)}>Ver {res.length} resultados</button></div>{filtros}</div>}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-linea p-3">
          <input autoFocus={matchMedia('(hover:hover)').matches} className="input min-w-0 basis-40 flex-1" placeholder="Buscar por nombre, objetivo, contenido, reglas…" value={f.q} onChange={e => set({ q: e.target.value })} aria-label="Buscar tareas" />
          <button className="btn lg:hidden" onClick={() => setPanel(true)}>Filtros{nf ? ` (${nf})` : ''}</button>
          <div className="flex overflow-hidden rounded-lg border border-linea" role="group" aria-label="Vista">{(['tarjetas', 'lista', 'compacta'] as Vista[]).map(v => <button key={v} onClick={() => { setVista(v); localStorage.setItem('ss.vista', v) }} aria-pressed={vista === v} className={'px-2.5 py-1.5 text-xs ' + (vista === v ? 'bg-pizarra text-white' : 'bg-hoja')}>{v}</button>)}</div>
          {pend > 0 && <button className="btn" onClick={() => setRevisando(true)}>Revisar ({pend})</button>}
          <button className="btn btn-p" onClick={crear}>+ Nueva tarea</button>
        </div>
        <div className="flex flex-wrap gap-1.5 border-b border-linea px-3 py-2" role="group" aria-label="Parte de la sesión">
          {['', ...SECCIONES.filter(Boolean)].map(sec => { const on = sec ? una && f.secciones[0] === sec : !f.secciones.length; return <button key={sec} aria-pressed={on} onClick={() => set({ secciones: sec ? [sec] : [] })} className={'shrink-0 rounded-lg px-3 py-2 text-sm font-bold uppercase tracking-wide ' + (on ? (sec ? bandaSeccion(sec) : 'bg-pizarra text-white') : 'border border-linea bg-hoja')}>{sec || 'Todas'}</button> })}
        </div>
        <div className="px-4 py-2 text-xs text-suave">{res.length} de {base.length} tareas{todas.length === 0 && ' · la biblioteca está vacía: impórtala en Ajustes'}</div>
        <div className={'flex-1 overflow-y-auto px-4 pb-6 ' + (vista === 'tarjetas' ? 'grid auto-rows-min gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-1')}>
          {grupos.map(g => <Fragment key={g.sec ?? 'busqueda'}>
          {g.sec !== null && <h3 className={'col-span-full mt-2 flex items-baseline justify-between gap-2 rounded-lg px-3 py-2 text-lg font-bold uppercase tracking-wide ' + bandaSeccion(g.sec)}>{nombreSeccion(g.sec)}<span className="text-sm font-semibold">{g.total} tareas</span></h3>}
          {g.lista.map(t => vista === 'tarjetas' ? (
            <button key={t.id} onClick={() => setAbierta(t.id)} className="flex flex-col overflow-hidden rounded-xl border border-linea bg-hoja text-left shadow-hoja transition hover:border-acento/50">
              <div className={'flex items-center justify-center bg-papel ' + (t.grafico ? 'h-52 shrink-0 py-1' : 'hidden')}>{t.grafico && <img loading="lazy" src={t.grafico} alt="" className="h-full object-contain" />}</div>
              <div className={'flex items-center justify-between gap-2 px-3 py-1 text-xs font-bold uppercase tracking-wide ' + bandaSeccion(t.seccion)}><span>{nombreSeccion(t.seccion)}</span><span className="font-semibold normal-case">{origen(t)}</span></div>
              <div className="p-3"><div className="line-clamp-2 text-sm font-semibold">{t.favorita && '★ '}{titulo(t)}</div>
                <div className="mt-1 line-clamp-2 text-xs text-suave">{t.objetivos || t.descripcion}</div>
                <div className="mt-2 flex flex-wrap gap-1">{usos.get(t.id) && <span className="chip !border-acento/40 !text-acento">usada {usos.get(t.id)!.veces}×</span>}{usos.get(t.id)?.valoracion && <span className={'chip ' + (usos.get(t.id)!.valoracion === 'repetir' ? '!border-ok !text-ok' : usos.get(t.id)!.valoracion === 'cambiar' ? '!text-aviso' : '!text-peligro')}>{usos.get(t.id)!.valoracion}</span>}{t.duracionMin != null && <span className="chip">{t.duracionMin}'</span>}{t.espacio && <span className="chip">{t.espacio}</span>}{t.etiquetas.map(e => <span key={e} className="chip">{e}</span>)}</div></div>
            </button>
          ) : (
            <button key={t.id} onClick={() => setAbierta(t.id)} className={'flex w-full items-center gap-3 rounded-lg border border-linea bg-hoja text-left hover:border-tinta/40 ' + (vista === 'lista' ? 'p-2.5' : 'px-2.5 py-1')}>
              {vista === 'lista' && (t.grafico ? <img loading="lazy" src={t.grafico} alt="" className="h-16 w-20 rounded bg-papel object-contain" /> : <div className="h-16 w-20 rounded bg-papel" />)}
              <div className="min-w-0 flex-1"><div className={'text-sm font-medium ' + (vista === 'lista' ? 'line-clamp-2' : 'truncate')}>{t.favorita && '★ '}{titulo(t)}</div>{vista === 'lista' && <div className="truncate text-xs text-suave">{t.objetivos || t.descripcion}</div>}{vista === 'lista' && <div className="text-[11px] text-suave sm:hidden">{t.seccion.toLowerCase()} {t.duracionMin != null && `· ${t.duracionMin}'`}</div>}</div>
              <span className={'shrink-0 text-xs text-suave ' + (vista === 'lista' ? 'hidden sm:inline' : '')}>{t.seccion.toLowerCase()} {t.duracionMin != null && `· ${t.duracionMin}'`}</span>
            </button>))}
          {g.total > g.lista.length && <p className="col-span-full py-3 text-center text-xs text-suave">Mostrando {g.lista.length} de {g.total} · {g.sec === null || una ? 'afina la búsqueda para ver el resto' : <button className="font-semibold underline" onClick={() => set({ secciones: [g.sec!] })}>ver más de esta parte</button>}</p>}
        </Fragment>)}
          {res.length === 0 && todas.length > 0 && <p className="col-span-full py-10 text-center text-sm text-suave">Ninguna tarea coincide. <button className="underline" onClick={() => setF(sinFiltros)}>Limpiar filtros</button></p>}
        </div>
      </section>
      {revisando && <Revision onClose={() => setRevisando(false)} onEditar={id => { setRevisando(false); setAbierta(id) }} />}
      {abierta && <Ficha id={abierta} onClose={() => setAbierta(null)} onOpen={setAbierta} />}
    </div>)
}
