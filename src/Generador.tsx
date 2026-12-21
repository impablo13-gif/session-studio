import { useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, nuevaTarea, tareaEnSesion, type Tarea } from './db'
import { generarEsquema, generarTarea, type Borrador, type Parametros } from './ia/generar'
import { getKey, getModelo, type Imagen } from './ia/gemini'
import { buscar, sinFiltros } from './search'
import EditorCampograma from './campograma/Editor'
import PitchCanvas from './campograma/PitchCanvas.jsx'
import { svgAPng } from './campograma/render'
import './campograma/campo.css'

const CAMPOS: [keyof Tarea, string][] = [['fundamentacion', 'Fundamentación'], ['objetivos', 'Objetivos'], ['contenidos', 'Contenidos'], ['descripcion', 'Organización y desarrollo'], ['reglas', 'Reglas'], ['consignas', 'Consignas'], ['comportamientos', 'Comportamientos esperados'], ['correcciones', 'Intervenciones del entrenador'], ['variables', 'Variables'], ['progresiones', 'Progresiones'], ['regresiones', 'Regresiones'], ['indicadores', 'Indicadores de evaluación']]
const PARAMS: [keyof Parametros, string, string][] = [['objetivo', 'Objetivo principal', 'p. ej. salida de presión'], ['jugadores', 'Jugadores', 'p. ej. 8 + 2 porteros'], ['espacio', 'Espacio', 'p. ej. 28x20'], ['duracion', 'Duración (min)', '10'], ['material', 'Material', 'p. ej. 2 minipalizadas'], ['categoria', 'Categoría / nivel', 'Juvenil DH'], ['complejidad', 'Complejidad', 'baja / media / alta'], ['tipo', 'Tipo de tarea', 'juego reducido, situacional…'], ['restricciones', 'Restricciones', 'p. ej. máx. 2 toques']]

export default function Generador({ onGuardada }: { onGuardada?: (id: string) => void }) {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [texto, setTexto] = useState(''); const [par, setPar] = useState<Parametros>({}); const [ajuste, setAjuste] = useState('')
  const [b, setB] = useState<Borrador | null>(null); const [png, setPng] = useState<string | null>(null)
  const [cargando, setCargando] = useState(''); const [error, setError] = useState(''); const [campo, setCampo] = useState(false); const [aviso, setAviso] = useState('')
  const sesiones = useLiveQuery(() => db.sesiones.orderBy('modificada').reverse().toArray(), []) ?? []
  const [base, setBase] = useState(''); const [sesId, setSesId] = useState(''); const [bloqueId, setBloqueId] = useState('')
  const [foto, setFoto] = useState<Imagen | null>(null)
  const ultima = useRef({ texto: '', par: {} as Parametros })
  const listo = !!getKey() && !!getModelo()
  const ras = useRef<HTMLDivElement>(null)

  const rasterizar = async (d: any) => { setPng(null); await new Promise(r => setTimeout(r, 400)); const svg = ras.current?.querySelector('svg.pitch-svg') as SVGSVGElement | null; if (svg) try { setPng(await svgAPng(svg)) } catch { /* se queda sin imagen, editable a mano */ } }
  const lanzar = async (fn: () => Promise<Borrador>, etiqueta: string) => {
    setCargando(etiqueta); setError(''); setAviso('')
    try { const r = await fn(); setB(r); setPng(null); await rasterizar(r.campograma) } catch (e: any) { setError(e.message) } finally { setCargando('') }
  }
  /** Reduce la foto a 1600 px y JPEG: menos datos enviados y más rápido. */
  const elegirFoto = async (f?: File) => {
    if (!f) return setFoto(null)
    const bmp = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
    setFoto({ mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] })
  }
  const generar = () => { ultima.current = { texto, par }; lanzar(() => generarTarea(texto, par, todas, undefined, foto ?? undefined), 'Generando tarea…') }
  const refinar = () => { if (!b || !ajuste.trim()) return; const i = ajuste; setAjuste(''); lanzar(() => generarTarea(ultima.current.texto, ultima.current.par, todas, { instruccion: i, actual: b }, foto ?? undefined), 'Aplicando el cambio…') }
  const soloEsquema = async () => { if (!b) return; setCargando('Redibujando el esquema…'); setError('')
    try { const d = await generarEsquema(b.tarea); setB({ ...b, campograma: d }); await rasterizar(d) } catch (e: any) { setError(e.message) } finally { setCargando('') } }
  const edit = (k: keyof Tarea, v: any) => b && setB({ ...b, tarea: { ...b.tarea, [k]: v } })
  const guardar = async (borrador: boolean, opts: { variante?: string; sesion?: string; bloque?: string } = {}) => {
    if (!b) return
    const t = nuevaTarea({ ...b.tarea, origen: 'ia', estado: 'pendiente_revision', etiquetas: ['IA', ...(borrador ? ['borrador'] : [])], campograma: b.campograma, grafico: png,
      relaciones: [...b.fuentes.map(f => ({ tipo: 'inspirada_en', id: f.id })), ...(opts.variante ? [{ tipo: 'variante', id: opts.variante }] : [])], observaciones: b.supuestos.length ? 'Supuestos de la IA: ' + b.supuestos.join('; ') : '', nombre: b.tarea.nombre })
    await db.tareas.add(t); await db.historial.add({ tareaId: t.id, ts: Date.now(), motivo: 'creada con IA (' + b.version + ')', snapshot: t })
    if (opts.variante) { const o = await db.tareas.get(opts.variante); if (o) await db.tareas.update(o.id, { relaciones: [...o.relaciones, { tipo: 'variante', id: t.id }] }) }
    if (opts.sesion && opts.bloque) { const se = await db.sesiones.get(opts.sesion); const bl = se?.bloques.find(x => x.uid === opts.bloque); if (se && bl) { bl.tareas.push({ ...tareaEnSesion(t), tipo: 'generada' }); await db.sesiones.put({ ...se, modificada: Date.now() }) } }
    setAviso((opts.sesion ? 'Guardada e incorporada a la sesión. ' : opts.variante ? 'Guardada como variante. ' : '') + (borrador ? 'Guardada como borrador en la biblioteca.' : 'Guardada en la biblioteca.')); onGuardada?.(t.id); setB(null); setPng(null)
  }
  return (
    <div className="grid h-full gap-4 overflow-y-auto p-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Generador de tareas</h1>
        {!listo && <p className="rounded-lg border border-aviso/40 bg-papel p-3 text-sm">Falta configurar Gemini (clave y modelo) en <b>Ajustes</b>.</p>}
        <label className="block text-sm">Foto de la pizarra o del folio (opcional)<input type="file" accept="image/*" className="input mt-1 w-full" onChange={e => elegirFoto(e.target.files?.[0])} /></label>
        {foto && <p className="text-xs text-suave">La foto se enviará a Google (Gemini) junto con el texto. No incluyas nombres de jugadores ni menores identificables.</p>}
        <label className="block text-sm">Describe la tarea con tus palabras<textarea className="input mt-1" rows={5} placeholder="Ej.: un 4 vs 3 para trabajar la salida de presión con el pívot de apoyo, intensidad alta, 12 minutos" value={texto} onChange={e => setTexto(e.target.value)} /></label>
        <details className="rounded-lg border border-linea bg-hoja p-3"><summary className="cursor-pointer text-sm font-medium">Parámetros (opcionales)</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">{PARAMS.map(([k, l, ph]) => <label key={k} className={'text-xs text-suave ' + (k === 'restricciones' || k === 'objetivo' ? 'col-span-2' : '')}>{l}<input className="input mt-0.5" placeholder={ph} value={par[k] ?? ''} onChange={e => setPar({ ...par, [k]: e.target.value })} /></label>)}</div></details>
        <button className="btn btn-p w-full" disabled={!listo || !!cargando || (!texto.trim() && !par.objetivo && !foto)} onClick={generar}>{b ? 'Regenerar desde cero' : 'Generar tarea'}</button>
        {b && <div className="space-y-1"><label className="text-sm">Pídele un cambio<textarea className="input mt-1" rows={2} placeholder="Ej.: hazla más difícil, añade un segundo balón…" value={ajuste} onChange={e => setAjuste(e.target.value)} /></label><button className="btn w-full" disabled={!!cargando || !ajuste.trim()} onClick={refinar}>Aplicar cambio</button></div>}
        <p className="text-xs text-suave">La IA propone; el criterio es tuyo. Todo lo generado queda marcado como «pendiente de revisión».</p>
      </div>
      <div className="min-w-0 space-y-3">
        {cargando && <p role="status" className="rounded-lg bg-papel p-3 text-sm">{cargando}</p>}
        {error && <p role="alert" className="rounded-lg border border-acento/40 bg-papel p-3 text-sm text-peligro">{error}</p>}
        {aviso && <p role="status" className="rounded-lg bg-papel p-3 text-sm text-ok">{aviso}</p>}
        {!b && !cargando && !error && !aviso && <p className="rounded-2xl border border-dashed border-linea p-10 text-center text-sm text-suave">La vista previa de la tarea aparecerá aquí.</p>}
        {b && <article className="space-y-4 rounded-2xl border border-linea bg-hoja p-4">
          <div className="flex flex-wrap items-center gap-2"><input className="input flex-1 text-lg font-semibold" value={b.tarea.nombre} onChange={e => edit('nombre', e.target.value)} aria-label="Nombre" /><span className="chip">Generada con IA · {b.version}</span></div>
          <div className="flex flex-wrap gap-3 text-sm text-suave">{[['espacio', 'Espacio'], ['jugadores', 'Jugadores'], ['material', 'Material']].map(([k, l]) => <label key={k} className="flex-1 min-w-32 text-xs">{l}<input className="input mt-0.5" value={String((b.tarea as any)[k] ?? '')} onChange={e => edit(k as keyof Tarea, e.target.value)} /></label>)}
            <label className="w-24 text-xs">Min<input type="number" className="input mt-0.5" value={b.tarea.duracionMin ?? ''} onChange={e => edit('duracionMin', e.target.value === '' ? null : +e.target.value)} /></label></div>
          <div>{png ? <img src={png} alt="Esquema de la tarea" className="max-h-72 rounded-lg border border-linea" /> : <p className="text-xs text-suave">Preparando esquema…</p>}
            <div className="mt-2 flex flex-wrap gap-2"><button className="btn" onClick={() => setCampo(true)}>Editar esquema</button><button className="btn" onClick={soloEsquema} disabled={!!cargando}>Regenerar solo el esquema</button></div></div>
          {CAMPOS.map(([k, l]) => <label key={k} className="block"><span className="text-xs font-semibold uppercase tracking-wide text-suave">{l}</span><textarea className="input mt-1" rows={Math.min(8, Math.max(2, String(b.tarea[k] ?? '').split('\n').length + 1))} value={String(b.tarea[k] ?? '')} onChange={e => edit(k, e.target.value)} /></label>)}
          {!!b.supuestos.length && <div className="rounded-lg bg-papel p-3 text-xs"><b>Supuestos de la IA (revisa):</b><ul className="ml-4 list-disc">{b.supuestos.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
          <div className="text-xs text-suave">{b.fuentes.length ? <>Inspirada en tareas de tu biblioteca: {b.fuentes.map(f => f.nombre || f.id).join(' · ')}</> : 'Creada desde cero (no se declaró ninguna tarea de la biblioteca como referencia).'}</div>
          <div className="flex flex-wrap gap-2 border-t border-linea pt-3"><button className="btn btn-p" onClick={() => guardar(false)}>Guardar en biblioteca</button><button className="btn" onClick={() => guardar(true)}>Guardar como borrador</button><button className="btn text-peligro" onClick={() => { if (confirm('¿Descartar esta tarea generada?')) setB(null) }}>Descartar</button></div>
          <div className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="space-y-1"><span className="text-suave">Guardar como variante de otra tarea</span><select className="input" value={base} onChange={e => setBase(e.target.value)}><option value="">Elige la tarea base…</option>{[...new Set([...b.fuentes.map(f => f.id), ...buscar(todas, { ...sinFiltros, q: b.tarea.nombre }).slice(0, 15).map(t => t.id)])].map(id => <option key={id} value={id}>{todas.find(t => t.id === id)?.nombre || id}</option>)}</select>
              <button className="btn w-full" disabled={!base} onClick={() => guardar(false, { variante: base })}>Guardar como variante</button></div>
            <div className="space-y-1"><span className="text-suave">Guardar e incorporar a una sesión</span>
              <select className="input" value={sesId} onChange={e => { setSesId(e.target.value); setBloqueId('') }}><option value="">Elige la sesión…</option>{sesiones.map(s => <option key={s.id} value={s.id}>{s.nombre} · {s.fecha}</option>)}</select>
              <select className="input" value={bloqueId} disabled={!sesId} onChange={e => setBloqueId(e.target.value)}><option value="">Elige el bloque…</option>{sesiones.find(s => s.id === sesId)?.bloques.map(x => <option key={x.uid} value={x.uid}>{x.nombre}</option>)}</select>
              <button className="btn w-full" disabled={!bloqueId} onClick={() => guardar(false, { sesion: sesId, bloque: bloqueId })}>Guardar e incorporar</button></div></div>
        </article>}
      </div>
      {b && <div ref={ras} aria-hidden style={{ position: 'fixed', left: -9999, top: 0, width: 900 }}><PitchCanvas diagram={b.campograma} onChange={() => {}} tool="select" setTool={() => {}} activeColor="rojo" selection={null} onSelectionChange={() => {}} /></div>}
      {campo && b && <EditorCampograma inicial={b.campograma} onCerrar={() => setCampo(false)} onGuardar={(d, p) => { setB({ ...b, campograma: d }); setPng(p); setCampo(false) }} />}
    </div>)
}
