import { useEffect, useMemo, useRef, useState } from 'react'
import BotonesExportar from './BotonesExportar'
import { docDeSesion, descargar } from './exportar'
import { avisar } from './toast'
import ImagenAmpliable from './ImagenAmpliable'
import AnadirRapido from './AnadirRapido'
import ModoPista from './ModoPista'
import Ficha from './Ficha'
import EditorCampograma from './campograma/Editor'
import { horario, avisoAsistencia, sumarDias, textoSesion, diaPartido, VALORACIONES, INTENSIDADES } from './plan'
import Alternativas from './Alternativas'
import Mes from './Mes'
import HojaPista from './HojaPista'
import { ArrowLeft, CalendarPlus, Copy, Eye, LayoutTemplate, Library, Send, Share2, Timer, Trash2, Undo2 } from 'lucide-react'
import { norm } from './search'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, nuevaSesion, tareaEnSesion, uid, validarCopia, marcarBorrada, type Bloque, type Sesion, type SesionTarea, type Tarea } from './db'
import { tinteSeccion } from './seccion'
import { buscar, sinFiltros } from './search'
import Leyenda from './Leyenda'
import { useEscape } from './useEscape'

const sumaBloque = (b: Bloque) => b.tareas.reduce((s, t) => s + (t.duracionMin ?? 0), 0)
const total = (s: Sesion) => s.bloques.reduce((a, b) => a + sumaBloque(b), 0)
const num = (v: string) => (v === '' ? null : Math.max(0, +v))

/* ───────── Lista de sesiones ───────── */
const lunes = (iso: string) => { const d = new Date((iso || new Date().toISOString().slice(0, 10)) + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10) }
const etiquetaSemana = (iso: string) => `Semana del ${new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`
const resumenIntensidad = (ss: Sesion[]) => INTENSIDADES.map(i => [i, ss.filter(s => s.intensidad === i).length] as const).filter(x => x[1]).map(([i, n]) => `${i} ×${n}`).join(', ')
/** Minutos por etiqueta en la semana (tarea sin duración cuenta como 0): qué se trabajó y cuánto. */
const contenidos = (ss: Sesion[]) => { const c = new Map<string, number>(); for (const s of ss) for (const b of s.bloques) for (const t of b.tareas) for (const e of t.snapshot.etiquetas) c.set(e, (c.get(e) ?? 0) + (t.duracionMin ?? 0)); return [...c].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, n]) => `${e} (${n} min)`).join(', ') }
const nTareas = (s: Sesion) => s.bloques.reduce((a, b) => a + b.tareas.length, 0)
const cuantas = (s: Sesion) => `${nTareas(s)} ${nTareas(s) === 1 ? 'tarea' : 'tareas'}`
const copiaDe = (s: Sesion, nombre: string, plantilla = false): Sesion => { const c = structuredClone(s); c.id = uid(); c.nombre = nombre; c.plantilla = plantilla; c.creada = c.modificada = Date.now(); c.bloques.forEach(b => { b.uid = uid(); b.tareas.forEach(t => { t.uid = uid(); delete t.valoracion }) }); return c }

export default function Sesiones({ abrirId }: { abrirId?: string | null }) {
  const lista = useLiveQuery(() => db.sesiones.orderBy('modificada').reverse().toArray(), [])
  const [id, setId] = useState<string | null>(abrirId ?? null)
  const [msg, setMsg] = useState(''), [q, setQ] = useState('')
  const [mes, setMes] = useState(() => localStorage.getItem('ss.mes') === '1')
  const crear = async () => { const s = nuevaSesion(); await db.sesiones.add(s); setId(s.id) }
  const duplicar = (s: Sesion) => db.sesiones.add(copiaDe(s, s.nombre + ' (copia)'))
  const aPlantilla = async (s: Sesion) => { await db.sesiones.add(copiaDe(s, s.nombre, true)); avisar('Guardada como plantilla') }
  const usar = async (p: Sesion) => { const c = copiaDe(p, p.nombre, false); c.fecha = new Date().toISOString().slice(0, 10); await db.sesiones.add(c); setId(c.id) }
  const borrar = async (s: Sesion) => { await db.sesiones.delete(s.id); await marcarBorrada(s.id); avisar(`Sesión «${s.nombre || 'sin nombre'}» eliminada`, async () => { await db.sesiones.put(s); await marcarBorrada(s.id, false) }) }
  const crearEn = async (fecha: string, partido: boolean) => { const s = nuevaSesion(); s.fecha = fecha; if (partido) { s.nombre = 'Partido'; s.intensidad = 'partido' } await db.sesiones.add(s); setId(s.id) }
  const verMes = (v: boolean) => { setMes(v); localStorage.setItem('ss.mes', v ? '1' : '') }
  const compartir = async (s: Sesion) => descargar(new Blob([JSON.stringify({ formato: 'session-studio-copia', version: 1, tareas: [], sesiones: [s], historial: [] })], { type: 'application/json' }), `${(s.nombre || 'sesion').replace(/[^\w\-]+/g, '-')}.sesion`)
  const importar = async (f: File) => {
    try { const c = validarCopia(JSON.parse(await f.text())); if (!c.sesiones.length) throw new Error('El archivo no contiene ninguna sesión'); for (const x of c.sesiones) await db.sesiones.add({ ...copiaDe(x, x.nombre), plantilla: x.plantilla }); setMsg(`Importada${c.sesiones.length > 1 ? 's' : ''} ${c.sesiones.length} sesión${c.sesiones.length > 1 ? 'es' : ''}.`) } catch (e: any) { setMsg('No se pudo importar: ' + e.message) }
  }
  const hoy = new Date().toISOString().slice(0, 10)
  const repetir = async (s: Sesion) => { const c = copiaDe(s, s.nombre); c.fecha = sumarDias(s.fecha || hoy, 7); c.balance = ''; c.bloques.forEach(b => b.tareas.forEach(t => (t.nota = ''))); await db.sesiones.add(c); avisar(`Copiada al ${new Date(c.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`, () => db.sesiones.delete(c.id)) }
  const enviar = async (s: Sesion) => {
    const text = textoSesion(s)
    try { if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); avisar('Texto copiado: pégalo en WhatsApp o en el correo') } } catch (e: any) { if (e?.name !== 'AbortError') setMsg('No se pudo enviar el texto.') }
  }
  if (id) return <Hoja key={id} id={id} onBack={() => setId(null)} />
  const plantillas = lista?.filter(s => s.plantilla) ?? [], reales = lista?.filter(s => !s.plantilla) ?? []
  const proxima = reales.filter(s => s.fecha >= hoy).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.horaInicio ?? '').localeCompare(b.horaInicio ?? ''))[0]
  const visibles = q.trim() ? reales.filter(s => norm([s.nombre, s.equipo, s.objetivoPrincipal, s.fecha, ...s.bloques.flatMap(b => b.tareas.map(t => t.snapshot.nombre))].join(' ')).includes(norm(q.trim()))) : reales
  const semanas = [...visibles.reduce((m, s) => m.set(lunes(s.fecha), [...(m.get(lunes(s.fecha)) ?? []), s]), new Map<string, Sesion[]>())].sort((a, b) => b[0].localeCompare(a[0]))
  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-center gap-2"><h1 className="mr-auto text-4xl">Sesiones</h1>
        <label className="btn cursor-pointer">Importar sesión<input type="file" accept=".sesion,.json" hidden onChange={e => { e.target.files?.[0] && importar(e.target.files[0]); e.target.value = '' }} /></label>
        <button className="btn btn-p" onClick={crear}>+ Nueva sesión</button></div>
      <div className="flex w-fit overflow-hidden rounded-lg border border-linea text-sm" role="group" aria-label="Vista de sesiones">{([[false, 'Lista'], [true, 'Mes']] as const).map(([v, l]) => <button key={l} className={'min-h-10 px-4 font-medium ' + (mes === v ? 'bg-pizarra text-white' : 'bg-hoja')} aria-pressed={mes === v} onClick={() => verMes(v)}>{l}</button>)}</div>
      {mes ? <Mes sesiones={reales} onAbrir={setId} onCrear={crearEn} /> : <>
      {proxima && !q && <button className="flex w-full items-center gap-4 rounded-2xl bg-pizarra p-4 text-left text-white transition hover:bg-pizarra-2" onClick={() => setId(proxima.id)}>
        <div className="min-w-0 flex-1"><div className="text-sm text-balon">{proxima.fecha === hoy ? 'Hoy' : proxima.fecha === sumarDias(hoy, 1) ? 'Mañana' : new Date(proxima.fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}{proxima.horaInicio && ` · ${proxima.horaInicio}`}{diaPartido(reales, proxima.fecha) && ` · ${diaPartido(reales, proxima.fecha)}`}</div>
          <div className="display line-clamp-2 text-2xl font-semibold">{proxima.nombre || 'Sin nombre'}</div><div className="text-sm text-white/70">{cuantas(proxima)}{proxima.lugar && ` · ${proxima.lugar}`}</div></div>
        <div className="text-center"><div className="marcador text-4xl">{total(proxima)}</div><div className="text-xs text-white/60">min</div></div></button>}
      {reales.length > 3 && <input type="search" className="input" placeholder="Buscar sesión por nombre, fecha, equipo o tarea…" aria-label="Buscar sesiones" value={q} onChange={e => setQ(e.target.value)} />}
      {q && !visibles.length && <p className="py-6 text-center text-sm text-suave">Ninguna sesión coincide.</p>}
      {msg && <p role="status" className="rounded-lg bg-hoja p-3 text-sm shadow-hoja">{msg}</p>}
      {lista?.length === 0 && <div className="card border-dashed p-10 text-center"><p className="display text-2xl">Todavía no hay sesiones</p><p className="mt-1 text-sm text-suave">Crea una y arrastra tareas desde la biblioteca, o genérala con IA en Generadores.</p></div>}
      {plantillas.length > 0 && <section><h2 className="mb-2 text-xl">Plantillas</h2><ul className="grid gap-2 sm:grid-cols-2">{plantillas.map(p => (
        <li key={p.id} className="card flex items-center gap-2 p-3"><div className="min-w-0 flex-1"><div className="truncate font-medium">{p.nombre}</div><div className="text-xs text-suave">{cuantas(p)} · {total(p)} min</div></div>
          <button className="btn btn-p" onClick={() => usar(p)}>Usar</button><button className="btn text-peligro" onClick={() => borrar(p)} aria-label={`Eliminar plantilla ${p.nombre}`}>✕</button></li>))}</ul></section>}
      {semanas.map(([lun, ss]) => (
        <section key={lun}><h2 className="mb-2 flex items-baseline gap-3 text-xl">{etiquetaSemana(lun)}<span className="text-sm font-normal text-suave">{ss.length} sesión{ss.length > 1 ? 'es' : ''} · {ss.reduce((a, s) => a + total(s), 0)} min{resumenIntensidad(ss) && ` · ${resumenIntensidad(ss)}`}</span></h2>
          {contenidos(ss) && <p className="-mt-1 mb-2 text-xs text-suave">Contenidos: {contenidos(ss)}</p>}
          <ul className="space-y-2">{ss.map(s => (
            <li key={s.id} className="card flex flex-wrap items-center gap-3 p-3">
              <div className="w-14 shrink-0 rounded-lg bg-pizarra py-1.5 text-center text-white" title="Duración total"><div className="marcador text-2xl">{total(s)}</div><div className="text-[10px] text-white/60">min</div></div>
              <button className="min-w-0 flex-1 text-left" onClick={() => setId(s.id)}>
                <div className="truncate text-base font-semibold">{s.nombre || 'Sin nombre'}</div>
                <div className="text-xs text-suave">{new Date(s.fecha + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' })}{s.equipo && ` · ${s.equipo}`} · {cuantas(s)}</div></button>
              <div className="flex w-full justify-between gap-1 sm:w-auto">{([['Enviar como texto', Send, enviar], ['Repetir la semana siguiente', CalendarPlus, repetir], ['Duplicar', Copy, duplicar], ['Guardar como plantilla', LayoutTemplate, aPlantilla], ['Descargar archivo para compartir', Share2, compartir], ['Eliminar', Trash2, borrar]] as const).map(([l, I, fn]) =>
                <button key={l} className={'btn btn-icono ' + (fn === borrar ? 'text-peligro' : '')} onClick={() => fn(s)} title={l} aria-label={`${l}: ${s.nombre || 'sin nombre'}`}><I size={17} aria-hidden /></button>)}</div>
            </li>))}</ul></section>))}
      </>}
    </div></div>)
}

function Hoja({ id, onBack }: { id: string; onBack: () => void }) {
  const [s, setS] = useState<Sesion | null>(null)
  const [pasado, setPasado] = useState<Sesion[]>([])
  const [estado, setEstado] = useState<'guardado' | 'guardando'>('guardado')
  const [destino, setDestino] = useState<string | null>(null) // uid del bloque al que se añade
  const [final, setFinal] = useState(false)
  const [det, setDet] = useState<string | null>(null)
  const primera = useRef(true)
  const todasT = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [pista, setPista] = useState(false), [ficha, setFicha] = useState<string | null>(null), [esq, setEsq] = useState<string | null>(null)
  const [arr, setArr] = useState<{ uid: string; sobre: string | null } | null>(null)
  const [ocultos, setOcultos] = useState<string[]>(() => JSON.parse(localStorage.getItem('ss.camposOcultos') ?? '[]')); const [cfg, setCfg] = useState(false)
  const toggleCampo = (k: string) => { const n = ocultos.includes(k) ? ocultos.filter(x => x !== k) : [...ocultos, k]; setOcultos(n); localStorage.setItem('ss.camposOcultos', JSON.stringify(n)) }
  useEffect(() => { db.sesiones.get(id).then(x => x && setS(x)) }, [id])
  useEffect(() => { // autoguardado
    if (!s) return
    if (primera.current) { primera.current = false; return }
    setEstado('guardando'); const h = setTimeout(async () => { await db.sesiones.put({ ...s, modificada: Date.now() }); setEstado('guardado') }, 500); return () => clearTimeout(h)
  }, [s])
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); deshacer() } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) })
  if (!s) return null
  const cambiar = (fn: (d: Sesion) => void, undo = true) => { if (undo) setPasado(p => [...p.slice(-49), s]); const d = structuredClone(s); fn(d); setS(d) }
  const deshacer = () => setPasado(p => { const u = p[p.length - 1]; if (u) setS(u); return p.slice(0, -1) })
  const campo = (k: keyof Sesion) => ({ value: (s[k] as any) ?? '', onChange: (e: any) => cambiar(d => ((d as any)[k] = e.target.value), false) })
  const bl = (u: string, d: Sesion) => d.bloques.find(b => b.uid === u)!
  const anadir = (bu: string, t: Tarea, pos?: number) => cambiar(d => { const b = bl(bu, d), st = tareaEnSesion(t); b.tareas.splice(pos ?? b.tareas.length, 0, st) })
  const mover = (stuid: string, bu: string, pos: number) => cambiar(d => { let it: SesionTarea | undefined; for (const b of d.bloques) { const i = b.tareas.findIndex(t => t.uid === stuid); if (i >= 0) { [it] = b.tareas.splice(i, 1); break } } if (it) bl(bu, d).tareas.splice(pos, 0, it) })
  // Arrastre táctil/lápiz con el asa ⋮⋮ (con ratón se usa el arrastre nativo de la fila).
  const bajo = (e: React.PointerEvent) => document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-tuid],[data-bloque]') as HTMLElement | null
  const clave = (el: HTMLElement | null) => (el ? (el.dataset.tuid ? 't:' + el.dataset.tuid : 'b:' + el.dataset.bloque) : null)
  const asa = (stuid: string) => ({
    onPointerDown: (e: React.PointerEvent) => { if (e.pointerType === 'mouse') return; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* sin puntero activo */ } setArr({ uid: stuid, sobre: null }) },
    onPointerMove: (e: React.PointerEvent) => { if (arr) setArr({ ...arr, sobre: clave(bajo(e)) }) },
    onPointerUp: (e: React.PointerEvent) => {
      const el = bajo(e); if (arr && el) { if (el.dataset.tuid) { for (const b of s.bloques) { const i = b.tareas.findIndex(t => t.uid === el.dataset.tuid); if (i >= 0) { mover(arr.uid, b.uid, i); break } } } else mover(arr.uid, el.dataset.bloque!, 1e6) }
      setArr(null)
    },
    onPointerCancel: () => setArr(null),
  })
  const planif = s.duracionPrevista, tot = total(s), dif = planif != null ? tot - planif : null
  const drop = (e: React.DragEvent, bu: string, pos: number) => {
    e.preventDefault(); e.stopPropagation()
    const st = e.dataTransfer.getData('st'), tid = e.dataTransfer.getData('tarea')
    if (st) mover(st, bu, pos); else if (tid) db.tareas.get(tid).then(t => t && anadir(bu, t, pos))
  }

  const hor = horario(s)
  const tEsq = esq ? s.bloques.flatMap(b => b.tareas).find(t => t.uid === esq) : undefined
  if (pista) return <ModoPista s={s} onClose={() => setPista(false)} onCambiar={fn => cambiar(fn)} />
  if (final) return <VistaFinal s={s} onBack={() => setFinal(false)} onPista={() => setPista(true)} />
  const noSalen = s.bloques.flatMap(b => b.tareas).filter(t => avisoAsistencia(t.snapshot, s.jugadores, s.porteros)).length
  const sustituir = (stuid: string, n: Tarea) => cambiar(d => { for (const b of d.bloques) { const j = b.tareas.findIndex(x => x.uid === stuid); if (j >= 0) b.tareas[j] = { ...tareaEnSesion(n), duracionMin: b.tareas[j].duracionMin ?? n.duracionMin } } })
  return (
    <div className="flex h-full">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center gap-1.5 border-b border-linea bg-papel/95 px-3 py-2 backdrop-blur sm:gap-2 sm:px-4">
          <button className="btn btn-icono" onClick={onBack} aria-label="Volver a sesiones"><ArrowLeft size={17} aria-hidden /><span className="hidden sm:inline">Sesiones</span></button>
          <span className="hidden text-xs text-suave sm:inline" role="status">{estado === 'guardado' ? 'Guardado' : 'Guardando…'}</span>
          <b className="marcador ml-1 text-xl sm:hidden">{tot}<small className="ml-0.5 text-xs font-normal text-suave">min</small></b>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button className="btn btn-icono" onClick={deshacer} disabled={!pasado.length} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={17} aria-hidden /><span className="hidden xl:inline">Deshacer</span></button>
            <button className="btn btn-icono" onClick={() => setDestino(destino ? null : s.bloques[0]?.uid ?? null)} aria-pressed={!!destino} aria-label="Biblioteca"><Library size={17} aria-hidden /><span className="hidden md:inline">{destino ? 'Cerrar biblioteca' : 'Biblioteca'}</span></button>
            <button className="btn btn-icono" onClick={() => setPista(true)} aria-label="Modo pista"><Timer size={17} aria-hidden /><span className="hidden md:inline">Modo pista</span></button>
            <BotonesExportar doc={() => docDeSesion(s)} />
            <button className="btn btn-icono btn-p" onClick={() => setFinal(true)} aria-label="Vista final"><Eye size={17} aria-hidden /><span className="hidden sm:inline">Vista final</span></button>
          </div>
        </div>
        <div className="mx-auto max-w-4xl space-y-4 p-4">
          <section className="card p-4">
            <input className="w-full border-0 bg-transparent text-2xl font-semibold outline-none" placeholder="Nombre de la sesión" {...campo('nombre')} />
            {(() => {
              const CAMPOS: [keyof Sesion, string, string, boolean][] = [['fecha', 'Fecha', 'date', true], ['horaInicio', 'Hora de inicio', 'time', true], ['jugadores', 'Jugadores', 'number', true], ['porteros', 'Porteros', 'number', true], ['duracionPrevista', 'Duración prevista (min)', 'number', true], ['intensidad', 'Intensidad', 'select', true], ['dia', 'Día', 'text', false], ['equipo', 'Equipo', 'text', false], ['categoria', 'Categoría', 'text', false], ['temporada', 'Temporada', 'text', false], ['microciclo', 'Microciclo', 'text', false], ['lugar', 'Lugar', 'text', false], ['entrenadores', 'Entrenadores', 'text', false]]
              const entrada = ([k, l, ty]: (typeof CAMPOS)[number]) => <label key={k} className="flex flex-col justify-end text-xs text-suave">{l}{ty === 'select' ? <select className="input mt-0.5" {...campo(k)}><option value="">—</option>{INTENSIDADES.map(x => <option key={x} value={x}>{x}</option>)}</select>
                : ty === 'number' ? <input type="number" inputMode="numeric" min="0" className="input mt-0.5" value={(s[k] as number | null | undefined) ?? ''} onChange={e => cambiar(d => ((d as any)[k] = num(e.target.value)), false)} />
                : <input type={ty} className="input mt-0.5" {...campo(k)} />}</label>
              const visibles = CAMPOS.filter(([k]) => !ocultos.includes(k)), resto = visibles.filter(c => !c[3])
              const rellenos = resto.map(([k]) => s[k]).filter(Boolean)
              return <>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{visibles.filter(c => c[3]).map(entrada)}</div>
                <details className="mt-3">
                  <summary className="cursor-pointer py-1 text-sm font-medium text-acento">Más datos{rellenos.length > 0 && <span className="ml-2 font-normal text-suave">{rellenos.join(' · ')}</span>}</summary>
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{resto.map(entrada)}</div>
                  <div className="mt-2 text-xs"><button className="underline text-suave" onClick={() => setCfg(!cfg)}>{cfg ? 'Cerrar' : 'Elegir qué campos mostrar'}</button>
                    {cfg && <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{CAMPOS.map(([k, l]) => <label key={k} className="flex items-center gap-1"><input type="checkbox" checked={!ocultos.includes(k)} onChange={() => toggleCampo(k)} />{l}</label>)}</div>}</div>
                </details>
              </>
            })()}
            <label className="mt-3 block text-xs text-suave">Objetivo principal<textarea className="input mt-0.5" rows={2} {...campo('objetivoPrincipal')} /></label>
            <label className="mt-3 block text-xs text-suave">Observaciones<textarea className="input mt-0.5" rows={2} {...campo('observaciones')} /></label>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
              <b>{tot} min</b>{planif != null && <span className={dif === 0 ? 'text-ok' : 'text-aviso'}>{dif === 0 ? 'ajustada a la duración prevista' : dif! > 0 ? `${dif} min de más` : `faltan ${-dif!} min`}</span>}
              {s.bloques.every(b => b.tareas.length) ? <span className="text-ok">todos los bloques tienen tareas</span> : <span className="text-aviso">hay bloques vacíos</span>}
            </div>
            {tot > 0 && <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-papel" aria-hidden>{s.bloques.map((b, i) => <div key={b.uid} title={`${b.nombre}: ${sumaBloque(b)} min`} style={{ width: `${(sumaBloque(b) / Math.max(tot, planif ?? 0)) * 100}%` }} className={['bg-tinta', 'bg-acento', 'bg-suave', 'bg-aviso', 'bg-ok'][i % 5]} />)}</div>}
          </section>

          {noSalen > 0 && <p className="rounded-xl border border-balon bg-balon/15 p-3 text-sm font-medium" role="status">{noSalen === 1 ? 'Una tarea no sale con la gente de hoy. Está marcada abajo, con alternativas.' : `${noSalen} tareas no salen con la gente de hoy. Están marcadas abajo, con alternativas.`}</p>}
          {s.bloques.map((b, bi) => (
            <section key={b.uid} data-bloque={b.uid} className={'card ' + (arr?.sobre === 'b:' + b.uid ? 'ring-2 ring-acento' : '')} onDragOver={e => e.preventDefault()} onDrop={e => drop(e, b.uid, b.tareas.length)}>
              <header className={'flex flex-wrap items-center gap-2 rounded-t-2xl border-b border-linea p-3 ' + tinteSeccion(b.nombre)}>
                <input className="min-w-0 flex-1 border-0 bg-transparent text-2xl font-bold uppercase tracking-wide outline-none" value={b.nombre} onChange={e => cambiar(d => (bl(b.uid, d).nombre = e.target.value), false)} aria-label="Nombre del bloque" />
                <div className="order-last flex w-full flex-wrap items-center gap-2 sm:order-none sm:w-auto">
                <span className="text-sm text-suave">{sumaBloque(b)} min{b.duracionMin != null && ` / ${b.duracionMin}`}{hor?.bloques[b.uid] && <b className="ml-2 text-acento">{hor.bloques[b.uid].ini}–{hor.bloques[b.uid].fin}</b>}</span>
                <label className="text-xs text-suave">pausa <input type="number" min="0" className="input !inline-block !w-14 px-1.5 py-0.5" value={b.pausaMin ?? ''} onChange={e => cambiar(d => (bl(b.uid, d).pausaMin = num(e.target.value)), false)} aria-label="Pausa tras el bloque en minutos (cambios, agua)" /></label>
                <label className="text-xs text-suave">previsto <input type="number" className="input !inline-block !w-16 px-1.5 py-0.5" value={b.duracionMin ?? ''} onChange={e => cambiar(d => (bl(b.uid, d).duracionMin = num(e.target.value)), false)} /></label>
                </div>
                <button className="btn px-2" disabled={bi === 0} onClick={() => cambiar(d => { [d.bloques[bi - 1], d.bloques[bi]] = [d.bloques[bi], d.bloques[bi - 1]] })} aria-label="Subir bloque">↑</button>
                <button className="btn px-2" disabled={bi === s.bloques.length - 1} onClick={() => cambiar(d => { [d.bloques[bi + 1], d.bloques[bi]] = [d.bloques[bi], d.bloques[bi + 1]] })} aria-label="Bajar bloque">↓</button>
                <button className="btn px-2 text-peligro" onClick={() => { if (!b.tareas.length || confirm(`Quitar el bloque "${b.nombre}" y sus ${b.tareas.length} tareas de esta sesión? (la biblioteca no cambia)`)) cambiar(d => d.bloques.splice(bi, 1)) }} aria-label="Quitar bloque">✕</button>
              </header>
              <div className="space-y-2 p-3">
                <input className="input" placeholder="Objetivo del bloque" value={b.objetivo} onChange={e => cambiar(d => (bl(b.uid, d).objetivo = e.target.value), false)} />
                {b.tareas.map((t, ti) => (
                  <div key={t.uid} data-tuid={t.uid} draggable onDragStart={e => e.dataTransfer.setData('st', t.uid)} onDragOver={e => e.preventDefault()} onDrop={e => drop(e, b.uid, ti)} className={'rounded-xl border border-linea bg-papel/60 p-2.5 ' + (arr?.sobre === 't:' + t.uid ? 'ring-2 ring-acento' : '') + (arr?.uid === t.uid ? ' opacity-50' : '')}>
                    <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                      <button {...asa(t.uid)} className="mt-0.5 cursor-grab touch-none select-none px-1 text-lg leading-none text-suave" title="Arrastra para reordenar" aria-label="Arrastrar para reordenar (con el dedo o el ratón)">⋮⋮</button>
                      {t.snapshot.grafico && <ImagenAmpliable src={t.snapshot.grafico} alt="Esquema" className="h-16 w-20 rounded bg-papel object-contain" />}
                      <div className="min-w-[10rem] flex-1">
                        <div className="flex flex-wrap items-center gap-2">{hor?.tareas[t.uid] && <span className="chip !border-acento/40 !text-acento">{hor.tareas[t.uid].ini}</span>}
                          <span className="group relative"><button className="text-left text-sm font-semibold hover:underline" onClick={() => setDet(det === t.uid ? null : t.uid)}>{t.snapshot.nombre || '(sin nombre)'}</button>
                            <span role="tooltip" className="card pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-72 p-2 text-xs font-normal group-focus-within:block [@media(hover:hover)]:group-hover:block">{t.snapshot.grafico && <img src={t.snapshot.grafico} alt="" className="mb-1.5 w-full rounded" />}<span className="line-clamp-6 whitespace-pre-wrap">{t.snapshot.descripcion}</span></span></span>
                          <span className="chip">{t.adaptacion.trim() ? 'adaptada' : t.tipo}</span>{t.snapshot.espacio && <span className="chip">{t.snapshot.espacio}</span>}{(() => { const a = avisoAsistencia(t.snapshot, s.jugadores, s.porteros); return a && <span className="chip !border-balon !bg-balon/15 !text-aviso" title="Estimación a partir del formato de la tarea">⚠ {a}</span> })()}</div>
                        <div className="line-clamp-2 text-xs text-suave">{t.snapshot.objetivos || t.snapshot.descripcion}</div>
                      </div>
                      <label className="whitespace-nowrap text-xs text-suave">min<input type="number" className="input ml-1 !inline-block !w-16 px-1.5 py-1" value={t.duracionMin ?? ''} onChange={e => cambiar(d => (bl(b.uid, d).tareas[ti].duracionMin = num(e.target.value)), false)} /></label>
                      <div className="flex w-full flex-wrap items-center gap-1 sm:w-auto [&>.btn]:!min-w-9 [&>.btn]:!px-1.5 sm:[&>.btn]:!px-2"><button className="btn px-2" disabled={ti === 0} onClick={() => mover(t.uid, b.uid, ti - 1)} aria-label="Subir">↑</button><button className="btn px-2" disabled={ti === b.tareas.length - 1} onClick={() => mover(t.uid, b.uid, ti + 1)} aria-label="Bajar">↓</button>
                        <select className="btn w-20 px-1 sm:w-28" value="" aria-label="Mover a otro bloque" onChange={e => e.target.value && mover(t.uid, e.target.value, 1e6)}><option value="">Mover…</option>{s.bloques.filter(x => x.uid !== b.uid).map(x => <option key={x.uid} value={x.uid}>→ {x.nombre}</option>)}</select>
                        {t.tareaId && todasT.some(x => x.id === t.tareaId) && <button className="btn px-2" onClick={() => setFicha(t.tareaId)} title="Abrir la ficha de la biblioteca">Ficha</button>}
                        <button className="btn px-2" onClick={() => cambiar(d => bl(b.uid, d).tareas.splice(ti + 1, 0, { ...structuredClone(t), uid: uid() }))} title="Duplicar en la sesión">⧉</button>
                        <button className="btn px-2 text-peligro" onClick={() => cambiar(d => bl(b.uid, d).tareas.splice(ti, 1))} title="Quitar de la sesión (no borra de la biblioteca)" aria-label="Quitar de la sesión">✕</button></div>
                    </div>
                    {avisoAsistencia(t.snapshot, s.jugadores, s.porteros) && <div className="mt-2 flex flex-wrap gap-2"><Alternativas s={s} tarea={t.snapshot} onElegir={n => sustituir(t.uid, n)} /></div>}
                    {det === t.uid && <div className="mt-2 space-y-2 border-t border-linea pt-2 text-sm">
                      {t.justificacion && <p className="rounded bg-papel p-2 text-xs"><b>Por qué esta tarea ({t.tipo === 'generada' ? 'generada con IA' : t.tipo}):</b> {t.justificacion}</p>}
                      {t.snapshot.descripcion && <p className="whitespace-pre-wrap">{t.snapshot.descripcion}</p>}
                      <button className="btn" onClick={() => setEsq(t.uid)}>{t.snapshot.grafico ? 'Editar el esquema en esta sesión' : 'Dibujar esquema en esta sesión'}</button>
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cómo ha funcionado"><span className="text-xs text-suave">¿Cómo ha ido?</span>{VALORACIONES.map(([v, l]) => <button key={v} className={'btn ' + (t.valoracion === v ? 'btn-p' : '')} aria-pressed={t.valoracion === v} onClick={() => cambiar(d => (bl(b.uid, d).tareas[ti].valoracion = t.valoracion === v ? undefined : v))}>{l}</button>)}</div>
                      <label className="block text-xs text-suave">Nota tras entrenar (qué funcionó, qué cambiarías)<textarea className="input mt-0.5" rows={2} value={t.nota ?? ''} onChange={e => cambiar(d => (bl(b.uid, d).tareas[ti].nota = e.target.value), false)} /></label>
                      <label className="block text-xs text-suave">Adaptación para esta sesión (el original no cambia)<textarea className="input mt-0.5" rows={2} value={t.adaptacion} onChange={e => cambiar(d => (bl(b.uid, d).tareas[ti].adaptacion = e.target.value), false)} /></label></div>}
                  </div>))}
                {!b.tareas.length && <p className="rounded-xl border border-dashed border-linea p-4 text-center text-sm text-suave">Arrastra una tarea aquí o pulsa «Añadir tarea».</p>}
                <AnadirRapido id={'ar-' + b.uid} tareas={todasT.filter(x => !x.archivada && x.estado !== 'duplicada')} onAdd={x => anadir(b.uid, x)} />
                <button className="btn" onClick={() => setDestino(b.uid)}>Buscar en la biblioteca</button>
                <textarea className="input" rows={1} placeholder="Observaciones del bloque" value={b.observaciones} onChange={e => cambiar(d => (bl(b.uid, d).observaciones = e.target.value), false)} />
              </div>
            </section>))}
          <section className="card p-4"><h2 className="mb-1 text-xl">Después de entrenar</h2><textarea className="input" rows={3} placeholder="Balance de la sesión: qué funcionó, qué ajustarías la próxima vez" value={s.balance ?? ''} onChange={e => cambiar(d => (d.balance = e.target.value), false)} /></section>
          <button className="btn w-full" onClick={() => cambiar(d => d.bloques.push({ uid: uid(), nombre: 'Nuevo bloque', objetivo: '', duracionMin: null, observaciones: '', tareas: [] }))}>+ Añadir bloque</button>
        </div>
      </div>
      {ficha && <Ficha id={ficha} onClose={() => setFicha(null)} onOpen={setFicha} />}
      {tEsq && <EditorCampograma inicial={tEsq.snapshot.campograma} referencia={tEsq.snapshot.campograma ? tEsq.snapshot.graficoOriginal : tEsq.snapshot.grafico} onCerrar={() => setEsq(null)} onGuardar={(dg, png) => { cambiar(d => { const x = d.bloques.flatMap(b => b.tareas).find(y => y.uid === esq)!; x.snapshot.graficoOriginal ??= x.snapshot.campograma ? null : x.snapshot.grafico; x.snapshot.campograma = dg; x.snapshot.grafico = png }); setEsq(null) }} />}
      {destino && <Panel bloque={s.bloques.find(b => b.uid === destino)?.nombre ?? ''} bloques={s.bloques} destino={destino} setDestino={setDestino} onAdd={t => anadir(destino, t)} onClose={() => setDestino(null)} />}
    </div>)
}

/* ───────── Panel de biblioteca (lateral en escritorio, pantalla completa en móvil) ───────── */
function Panel({ bloques, destino, setDestino, onAdd, onClose }: { bloque: string; bloques: Bloque[]; destino: string; setDestino: (u: string) => void; onAdd: (t: Tarea) => void; onClose: () => void }) {
  useEscape(onClose)
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [q, setQ] = useState(''); const [sec, setSec] = useState<string[]>([]); const [graf, setGraf] = useState(false); const [ult, setUlt] = useState('')
  const res = useMemo(() => buscar(todas, { ...sinFiltros, q, secciones: sec, soloGrafico: graf }), [todas, q, sec, graf])
  return (
    <aside className="fixed inset-0 z-30 flex flex-col bg-hoja lg:static lg:inset-auto lg:z-auto lg:w-[24rem] lg:shrink-0 lg:border-l lg:border-linea no-print" aria-label="Biblioteca de tareas">
      <div className="space-y-2 border-b border-linea p-3">
        <div className="flex items-center gap-2"><b className="flex-1">Biblioteca</b><button className="btn" onClick={onClose}>Cerrar</button></div>
        <input autoFocus className="input" placeholder="Buscar tarea…" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar en la biblioteca" />
        <div className="flex flex-wrap gap-1.5">{['CALENTAMIENTO', 'PARTE PRINCIPAL', 'VUELTA A LA CALMA'].map(x => <button key={x} className={'chip ' + (sec.includes(x) ? 'chip-on' : '')} onClick={() => setSec(sec.includes(x) ? sec.filter(y => y !== x) : [...sec, x])}>{x.toLowerCase()}</button>)}
          <button className={'chip ' + (graf ? 'chip-on' : '')} onClick={() => setGraf(!graf)}>con esquema</button></div>
        <label className="flex items-center gap-2 text-xs text-suave">Añadir a:<select className="input py-1" value={destino} onChange={e => setDestino(e.target.value)}>{bloques.map(b => <option key={b.uid} value={b.uid}>{b.nombre}</option>)}</select></label>
        {ult && <p className="text-xs text-ok" role="status">Añadida: {ult}</p>}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        <p className="text-xs text-suave">{res.length} tareas · pulsa «Añadir» o arrastra la tarjeta a un bloque</p>
        {res.slice(0, 60).map(t => (
          <div key={t.id} draggable onDragStart={e => e.dataTransfer.setData('tarea', t.id)} className="flex gap-2 rounded-xl border border-linea p-2">
            {t.grafico ? <img loading="lazy" src={t.grafico} alt="" className="h-16 w-20 rounded bg-papel object-contain" /> : <div className="h-16 w-20 rounded bg-papel" />}
            <div className="min-w-0 flex-1"><div className="line-clamp-2 text-sm font-medium">{t.nombre || `Sin nombre · ${t.seccion.toLowerCase()}`}</div><div className="line-clamp-2 text-xs text-suave">{t.objetivos || t.descripcion}</div><div className="mt-1 text-xs text-suave">{t.duracionMin != null && `${t.duracionMin}' `}{t.espacio}</div></div>
            <button className="btn self-center" onClick={() => { onAdd(t); setUlt(t.nombre || '(sin nombre)') }}>Añadir</button>
          </div>))}
      </div>
    </aside>)
}

/* ───────── Vista final: hoja limpia (imprimir, exportar o pasar al modo pista) ───────── */
function VistaFinal({ s, onBack, onPista }: { s: Sesion; onBack: () => void; onPista: () => void }) {
  const hor = horario(s)
  const [una, setUna] = useState(false)
  useEscape(onBack)
  return (
    <div className="vista-final fixed inset-0 z-40 overflow-y-auto bg-linea/60">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-linea bg-papel p-2"><button className="btn" onClick={onBack}>← Volver a editar</button><button className="btn" onClick={() => window.print()}>Imprimir</button><button className="btn" aria-pressed={una} onClick={() => setUna(!una)}>{una ? 'Ver hoja completa' : 'Hoja de pista (1 página)'}</button><button className="btn" onClick={onPista}>Modo pista</button><BotonesExportar doc={() => docDeSesion(s)} /></div>
      {una ? <HojaPista s={s} /> : <article className="hoja-final mx-auto my-4 max-w-[210mm] bg-white p-4 text-[12px] leading-snug shadow sm:p-[12mm] print:m-0 print:max-w-none print:p-0 print:text-[11px] print:shadow-none">
        <header className="border-b-2 border-acento pb-2"><div className="text-[10px] font-semibold uppercase tracking-widest text-acento">{s.temporada && `Temporada ${s.temporada}`}</div>
          <h1 className="text-3xl">{s.nombre}</h1>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5">{[['Fecha', s.fecha], ['Día', s.dia], ['Hora', s.horaInicio], ['Equipo', s.equipo], ['Categoría', s.categoria], ['Microciclo', s.microciclo], ['Lugar', s.lugar], ['Jugadores', s.jugadores], ['Porteros', s.porteros], ['Intensidad', s.intensidad], ['Entrenadores', s.entrenadores], ['Duración', `${total(s)} min${s.duracionPrevista ? ` (prevista ${s.duracionPrevista})` : ''}`]].filter(x => x[1] != null && x[1] !== '').map(([k, v]) => <span key={k as string}><b>{k}:</b> {v}</span>)}</div></header>
        {s.objetivoPrincipal && <p className="mt-2"><b>Objetivo principal:</b> {s.objetivoPrincipal}</p>}
        {s.justificacion && <p className="mt-1"><b>Justificación metodológica:</b> {s.justificacion}</p>}
        {s.observaciones && <p className="mt-1"><b>Observaciones:</b> {s.observaciones}</p>}
        {s.bloques.map(b => (
          <section key={b.uid} className="mt-3">
            <h2 className="flex justify-between gap-2 border-l-8 border-l-balon bg-pizarra px-3 py-2 text-base font-bold uppercase tracking-wide text-white [print-color-adjust:exact]"><span>{b.nombre}{hor?.bloques[b.uid] && <span className="ml-3 text-balon">{hor.bloques[b.uid].ini}–{hor.bloques[b.uid].fin}</span>}</span><span>{sumaBloque(b)} min</span></h2>
            {b.objetivo && <p className="px-1 pt-1"><b>Objetivo:</b> {b.objetivo}</p>}
            {b.tareas.map((t, i) => (
              <div key={t.uid} className="tarea-final grid grid-cols-1 gap-2 border-b border-linea px-1 py-2 sm:grid-cols-[1fr_38mm] sm:gap-3">
                {t.snapshot.grafico && <ImagenAmpliable src={t.snapshot.grafico} alt={`Esquema de ${t.snapshot.nombre}`} className="mx-auto max-h-72 w-auto rounded sm:order-2 sm:max-h-none sm:w-full" />}
                <div className="sm:order-1"><div className="flex justify-between gap-2 font-bold"><span>{hor?.tareas[t.uid] && <span className="mr-2 text-acento">{hor.tareas[t.uid].ini}</span>}{i + 1}. {t.snapshot.nombre || '(sin nombre)'}</span><span className="shrink-0">{t.duracionMin != null && `${t.duracionMin}'`}{t.snapshot.espacio && ` · ${t.snapshot.espacio}`}</span></div>
                  <p className="mt-0.5 whitespace-pre-wrap">{t.snapshot.descripcion}</p>
                  {t.snapshot.objetivos && <p className="mt-0.5"><b>Objetivos:</b> {t.snapshot.objetivos}</p>}
                  {t.adaptacion.trim() && <p className="mt-0.5 rounded bg-papel p-1"><b>Adaptación:</b> {t.adaptacion}</p>}
                  {t.nota?.trim() && <p className="mt-0.5 rounded bg-balon/15 p-1"><b>Tras entrenar:</b> {t.nota}</p>}</div>
              </div>))}
            {b.observaciones && <p className="px-1 pt-1 italic">{b.observaciones}</p>}
          </section>))}
        {s.balance && <p className="mt-3 rounded bg-papel p-2"><b>Después de entrenar:</b> {s.balance}</p>}
        {s.bloques.some(b => b.tareas.some(t => t.snapshot.campograma)) && <footer className="mt-3 border-t border-linea pt-1"><Leyenda compacta /></footer>}
      </article>}
      <style>{`@media print{@page{size:A4;margin:12mm}.tarea-final{break-inside:avoid}body{background:#fff}.vista-final{position:static!important;overflow:visible!important;height:auto!important;background:#fff!important}html,body,#root,main,#root>div{height:auto!important;overflow:visible!important}}`}</style>
    </div>)
}
