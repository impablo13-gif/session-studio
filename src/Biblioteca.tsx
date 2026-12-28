import { Fragment, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { cambiarLote, db, nuevaTarea, type Tarea } from './db'
import { avisar } from './toast'
import { agruparVersiones, buscar, compararVersion, formato, nFiltros, sinFiltros, usaMaterial, type Filtros } from './search'
import { alternar, cuenta, FiltroValoracion, Grupo } from './Filtros'
import Ficha from './Ficha'
import { bandaSeccion, nombreSeccion, numSesion, ordenSeccion, SECCIONES } from './seccion'
import Revision from './Revision'
import { puedoSalir } from './cambios'
import { encaja, ordenValoracion, pasaUso, temasDe, textoJugadores, usoPorTarea } from './plan'

type Vista = 'tarjetas' | 'lista' | 'compacta'
export default function Biblioteca({ temaInicial = '' }: { temaInicial?: string }) {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [f, setF] = useState<Filtros>(() => (temaInicial ? { ...sinFiltros, temas: [temaInicial] } : sinFiltros))
  const [vista, setVista] = useState<Vista>(() => (localStorage.getItem('ss.vista') as Vista) || 'tarjetas')
  const [abierta, ponerAbierta] = useState<string | null>(null)
  const setAbierta = (id: string | null) => { if (puedoSalir()) ponerAbierta(id) }
  const [panel, setPanel] = useState(false)
  const [revisando, setRevisando] = useState(false)
  const pend = todas.filter(t => !t.archivada && !['revisada', 'duplicada', 'manual'].includes(t.estado)).length
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), []) ?? []
  const usos = useMemo(() => usoPorTarea(sesiones), [sesiones])
  const [sinUsar, setSinUsar] = useState(false)
  const [valor, setValor] = useState('')
  const [agrupa, setAgrupa] = useState(() => localStorage.getItem('ss.agrupar') !== '0'), [abiertas, setAbiertas] = useState<string[]>([])
  const res = useMemo(() => buscar(todas, f).filter(t => pasaUso(usos.get(t.id), sinUsar, valor)).sort((a, b) => (f.q ? 0 : ordenValoracion(usos.get(a.id)?.valoracion) - ordenValoracion(usos.get(b.id)?.valoracion))), [todas, f, sinUsar, valor, usos])
  const base = todas.filter(t => !t.archivada && t.estado !== 'duplicada')
  const set = (p: Partial<Filtros>) => setF({ ...f, ...p })
  const nf = nFiltros(f) + +sinUsar + +!!valor
  const limpiar = () => { setF(sinFiltros); setSinUsar(false); setValor('') }
  const nTemas = useMemo(() => cuenta(todas.filter(t => !t.archivada && t.estado !== 'duplicada').flatMap(temasDe)), [todas])
  const nCol = useMemo(() => cuenta(todas.flatMap(t => t.colecciones ?? [])), [todas])
  const enColeccion = async () => {
    const c = prompt(`¿En qué colección guardo estas ${res.length} tareas?${nCol.length ? `\nYa tienes: ${nCol.map(x => x[0]).join(', ')}` : ''}`)?.trim(); if (!c) return
    const ids = res.filter(t => !t.colecciones?.includes(c)).map(t => t.id); if (!ids.length) return avisar(`Ya estaban todas en «${c}»`)
    avisar(`${ids.length} ${ids.length === 1 ? 'tarea añadida' : 'tareas añadidas'} a «${c}»`, await cambiarLote(ids, t => ({ colecciones: [...(t.colecciones ?? []), c] }), 'colección'), 15000)
  }
  /** Cambia el nombre de la colección o, sin nombre nuevo, la quita. Las tareas no se tocan. */
  const cambiarColeccion = async (c: string, n: string) => {
    const deshacer = await cambiarLote(todas.filter(t => t.colecciones?.includes(c)).map(t => t.id), t => ({ colecciones: [...new Set(t.colecciones!.map(x => (x === c ? n : x)).filter(Boolean))] }), 'colección')
    set({ colecciones: n ? [n] : [] }); avisar(n ? `Ahora se llama «${n}»` : `Colección «${c}» quitada; sus tareas siguen en la biblioteca`, deshacer, 15000)
  }
  const crear = async () => { const t = nuevaTarea({ nombre: 'Nueva tarea' }); await db.tareas.add(t); setAbierta(t.id) }

  const filtros = (
    <div className="space-y-5">
      <div><Grupo titulo="Mis colecciones" opciones={nCol} sel={f.colecciones} onT={v => set({ colecciones: alternar(f.colecciones, v) })} />
        {f.colecciones.length === 1 && <div className="mt-1.5 flex gap-3 text-xs"><button className="text-acento underline" onClick={() => { const c = f.colecciones[0], n = prompt('Nuevo nombre de la colección', c)?.trim(); if (n && n !== c) cambiarColeccion(c, n) }}>Cambiar nombre</button><button className="text-peligro underline" onClick={() => cambiarColeccion(f.colecciones[0], '')}>Quitar colección</button></div>}</div>
      <Grupo titulo="Contenido" opciones={nTemas} sel={f.temas} onT={v => set({ temas: alternar(f.temas, v) })} />
      <Grupo titulo="Formato (por el nombre)" opciones={cuenta(base.map(formato).filter(Boolean)).slice(0, 12)} sel={f.formatos} onT={v => set({ formatos: alternar(f.formatos, v) })} />
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold uppercase tracking-wide text-suave">Material<input className="input mt-1 w-full font-normal normal-case" placeholder="conos, petos…" value={f.material} onChange={e => set({ material: e.target.value })} /></label>
        <label className="text-xs font-semibold uppercase tracking-wide text-suave">Jugadores hoy<input type="number" min={1} className="input mt-1 w-full font-normal normal-case" placeholder="nº" value={f.jugMax ?? ''} onChange={e => set({ jugMax: e.target.value === '' ? null : +e.target.value })} /></label>
      </div>
      <Grupo titulo="Etiquetas" opciones={cuenta(todas.flatMap(t => t.etiquetas))} sel={f.etiquetas} onT={v => set({ etiquetas: alternar(f.etiquetas, v) })} />
      <Grupo titulo="Estado de revisión" opciones={cuenta(todas.map(t => t.estado))} sel={f.estados} onT={v => set({ estados: alternar(f.estados, v) })} />
      <div><h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-suave">Duración (min)</h4>
        <div className="flex items-center gap-2"><input type="number" className="input w-20" placeholder="mín" aria-label="Duración mínima en minutos" value={f.durMin ?? ''} onChange={e => set({ durMin: e.target.value === '' ? null : +e.target.value })} />–
          <input type="number" className="input w-20" placeholder="máx" aria-label="Duración máxima en minutos" value={f.durMax ?? ''} onChange={e => set({ durMax: e.target.value === '' ? null : +e.target.value })} /></div></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sinUsar} onChange={e => setSinUsar(e.target.checked)} />No usadas en los últimos 30 días</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={agrupa} onChange={e => { setAgrupa(e.target.checked); localStorage.setItem('ss.agrupar', e.target.checked ? '1' : '0') }} />Juntar las que se llaman igual</label>
      <FiltroValoracion valor={valor} onCambiar={setValor} />
      {([['soloGrafico', 'Solo con esquema'], ['soloFav', 'Solo favoritas'], ['verDuplicadas', 'Incluir duplicadas'], ['verArchivadas', 'Incluir archivadas']] as const).map(([k, l]) =>
        <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f[k]} onChange={e => set({ [k]: e.target.checked })} />{l}</label>)}
      <button className="btn w-full" disabled={!nf && !f.q} onClick={limpiar}>Limpiar filtros{nf ? ` (${nf})` : ''}</button>
    </div>)

  const titulo = (t: Tarea) => t.nombre || `Sin nombre · ${(t.seccion || 'tarea').toLowerCase()}`
  // Sin búsqueda: agrupadas por parte de la sesión y, dentro, por sesión (la más reciente primero).
  const una = f.secciones.length === 1
  const junta = (ts: Tarea[]) => (agrupa ? agruparVersiones(ts) : ts.map(t => [t]))
  const grupo = (clave: string, titulo: string, sec: string | null, ts: Tarea[], max: number) => { const v = junta(ts), lista = v.slice(0, max); return { clave, titulo, sec, total: ts.length, lista, vistas: lista.reduce((n, x) => n + x.length, 0) } }
  // Con «Jugadores hoy»: primero las que salen seguro; aparte, las que no dicen cuántos piden.
  const grupos = f.jugMax != null ? [grupo('si', `Salen con ${f.jugMax}`, null, res.filter(t => encaja(t, f.jugMax!)), 200), grupo('nose', 'No indica jugadores', null, res.filter(t => encaja(t, f.jugMax!) === null), 200)].filter(g => g.total)
    : f.q ? [grupo('busqueda', '', null, res, 200)]
    : [...new Set(res.map(t => t.seccion))].sort((a, b) => ordenSeccion(a) - ordenSeccion(b)).map(sec =>
      grupo(sec, nombreSeccion(sec), sec, res.filter(t => t.seccion === sec).sort((a, b) => numSesion(b.procedencia) - numSesion(a.procedencia)), una ? 300 : 60))
  const origen = (t: Tarea) => numSesion(t.procedencia) ? `Sesión ${numSesion(t.procedencia)}${t.procedencia?.fecha ? ' · ' + t.procedencia.fecha : ''}` : ''

  const carta = (t: Tarea, nota = '') => vista === 'tarjetas' ? (
            <button onClick={() => setAbierta(t.id)} className="flex flex-col overflow-hidden rounded-xl border border-linea bg-hoja text-left shadow-hoja transition hover:border-acento/50">
              <div className={'flex items-center justify-center bg-papel ' + (t.grafico ? 'h-52 shrink-0 py-1' : 'hidden')}>{t.grafico && <img loading="lazy" src={t.grafico} alt="" className="h-full object-contain" />}</div>
              <div className={'flex items-center justify-between gap-2 px-3 py-1 text-xs font-bold uppercase tracking-wide ' + bandaSeccion(t.seccion)}><span>{nombreSeccion(t.seccion)}</span><span className="font-semibold normal-case">{origen(t)}</span></div>
              <div className="p-3"><div className="line-clamp-2 text-sm font-semibold">{t.favorita && '★ '}{titulo(t)}</div>
                <div className="mt-1 line-clamp-2 text-xs text-suave">{t.objetivos || t.descripcion}</div>
                <div className="mt-2 flex flex-wrap gap-1">{nota && <span className="chip !text-tinta">{nota}</span>}{f.material.trim() && usaMaterial(t, f.material) === 'estimado' && <span className="chip" title="El material se menciona en el texto, no en su campo">material estimado</span>}{textoJugadores(t) && <span className="chip">{textoJugadores(t)}</span>}{!!usos.get(t.id)?.veces && <span className="chip !border-acento/40 !text-acento">usada {usos.get(t.id)!.veces}×</span>}{usos.get(t.id)?.proxima && <span className="chip">programada el {usos.get(t.id)!.proxima!.split('-').reverse().slice(0, 2).join('/')}</span>}{usos.get(t.id)?.valoracion && <span className={'chip ' + (usos.get(t.id)!.valoracion === 'repetir' ? '!border-ok !text-ok' : usos.get(t.id)!.valoracion === 'cambiar' ? '!text-aviso' : '!text-peligro')}>{usos.get(t.id)!.valoracion}</span>}{t.duracionMin != null && <span className="chip">{t.duracionMin}'</span>}{t.espacio && <span className="chip">{t.espacio}</span>}{t.etiquetas.map(e => <span key={e} className="chip">{e}</span>)}</div></div>
            </button>
    ) : (
            <button onClick={() => setAbierta(t.id)} className={'flex w-full items-center gap-3 rounded-lg border border-linea bg-hoja text-left hover:border-tinta/40 ' + (vista === 'lista' ? 'p-2.5' : 'px-2.5 py-1')}>
              {vista === 'lista' && (t.grafico ? <img loading="lazy" src={t.grafico} alt="" className="h-16 w-20 rounded bg-papel object-contain" /> : <div className="h-16 w-20 rounded bg-papel" />)}
              <div className="min-w-0 flex-1"><div className={'text-sm font-medium ' + (vista === 'lista' ? 'line-clamp-2' : 'truncate')}>{t.favorita && '★ '}{titulo(t)}{nota && <span className="chip ml-2">{nota}</span>}</div>{vista === 'lista' && <div className="truncate text-xs text-suave">{t.objetivos || t.descripcion}</div>}{vista === 'lista' && <div className="text-[11px] text-suave sm:hidden">{t.seccion.toLowerCase()} {t.duracionMin != null && `· ${t.duracionMin}'`}</div>}</div>
              <span className={'shrink-0 text-xs text-suave ' + (vista === 'lista' ? 'hidden sm:inline' : '')}>{t.seccion.toLowerCase()} {t.duracionMin != null && `· ${t.duracionMin}'`}</span>
            </button>)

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
        <div className="px-4 py-2 text-xs text-suave">{res.length} de {base.length} tareas{f.temas.map(x => <button key={x} className="chip chip-on ml-2" onClick={() => set({ temas: alternar(f.temas, x) })} aria-label={`Quitar el filtro ${x}`}>{x} ✕</button>)}{f.colecciones.map(x => <button key={x} className="chip chip-on ml-2" onClick={() => set({ colecciones: alternar(f.colecciones, x) })} aria-label={`Dejar de filtrar por la colección ${x}`}>{x} ✕</button>)}{(nf > 0 || !!f.q) && res.length > 0 && <button className="ml-2 min-h-8 text-acento underline" onClick={enColeccion}>Guardar estas {res.length} en una colección…</button>}{todas.length === 0 && ' · la biblioteca está vacía: impórtala en Ajustes'}</div>
        <div className={'flex-1 overflow-y-auto px-4 pb-6 ' + (vista === 'tarjetas' ? 'grid auto-rows-min gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-1')}>
          {grupos.map(g => <Fragment key={g.clave}>
          {g.titulo && <h3 className={'col-span-full mt-2 flex items-baseline justify-between gap-2 rounded-lg px-3 py-2 text-lg font-bold uppercase tracking-wide ' + (g.sec === null ? 'bg-pizarra text-white' : bandaSeccion(g.sec))}>{g.titulo}<span className="text-sm font-semibold">{g.total} tareas</span></h3>}
          {g.lista.map(([t, ...otras]) => { const k = g.clave + t.id, ver = abiertas.includes(k); return <Fragment key={t.id}>
            <div className="flex min-w-0 flex-col gap-1">{carta(t)}
              {otras.length > 0 && <button className="btn w-full" aria-expanded={ver} onClick={() => setAbiertas(alternar(abiertas, k))}>{ver ? 'Ocultar' : 'Ver'} {otras.length} más con este nombre</button>}</div>
            {ver && otras.map(o => <div key={o.id} className="flex min-w-0 flex-col border-l-4 border-balon pl-2">{carta(o, compararVersion(t, o))}</div>)}
          </Fragment> })}
          {g.total > g.vistas && <p className="col-span-full py-3 text-center text-xs text-suave">Mostrando {g.vistas} de {g.total} · {g.sec === null || una ? 'afina la búsqueda para ver el resto' : <button className="font-semibold underline" onClick={() => set({ secciones: [g.sec!] })}>ver más de esta parte</button>}</p>}
        </Fragment>)}
          {res.length === 0 && todas.length > 0 && <p className="col-span-full py-10 text-center text-sm text-suave">Ninguna tarea coincide. <button className="underline" onClick={limpiar}>Limpiar filtros</button></p>}
        </div>
      </section>
      {revisando && <Revision onClose={() => setRevisando(false)} onEditar={id => { setRevisando(false); setAbierta(id) }} />}
      {abierta && <Ficha key={abierta} id={abierta} onClose={() => ponerAbierta(null)} onOpen={ponerAbierta} />}
    </div>)
}
