import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera } from 'lucide-react'
import { db, type Tarea } from './db'
import { marcarPendiente, puedoSalir } from './cambios'
import { conHabituales } from './habituales'
import { prepararFoto } from './ia/foto'
import { getKey, getModelo, type Imagen } from './ia/gemini'
import { importarSesiones } from './copias'
import { avisar } from './toast'
import { aSesion, desdeJSON, extraerJSON, INSTRUCCIONES_JSON, dibujarFilas, dibujoCorto, leerHoja, type Fila, type Lectura } from './ia/hoja'
import EditorCampograma from './campograma/Editor'
import { rasterizarDiagrama } from './campograma/raster'
import ImagenAmpliable from './ImagenAmpliable'
import PistaVacia from './PistaVacia'

const MAX = 4, url = (f: Imagen) => `data:${f.mime};base64,${f.data}`

/** De una foto de la hoja escrita a mano (o de un JSON pegado) a la sesión completa, con revisión antes de guardar. */
export default function DesdeFoto({ json = false, onAbrir }: { json?: boolean; onAbrir: (id: string) => void }) {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const [fotos, setFotos] = useState<Imagen[]>([]), [nota, setNota] = useState(''), [texto, setTexto] = useState(''), [l, setL] = useState<Lectura | null>(null)
  const [paso, setPaso] = useState(''), [error, setError] = useState(''), [editar, setEditar] = useState<Fila | null>(null)
  const listo = !!getKey() && !!getModelo()
  useEffect(() => { // lo leído aún no está guardado: se avisa antes de salir o cerrar
    marcarPendiente(!!l || !!paso); if (!l && !paso) return
    const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', f)
    return () => { window.removeEventListener('beforeunload', f); marcarPendiente(false) }
  }, [l, paso])

  const anadir = async (fs: File[]) => { setError(''); try { const n: Imagen[] = []; for (const f of fs.slice(0, MAX - fotos.length)) n.push(await prepararFoto(f, 2200)); setFotos(x => [...x, ...n].slice(0, MAX)); if (fs.length > MAX - fotos.length) setError(`Como mucho ${MAX} fotos por sesión.`) } catch (e: any) { setError(e.message) } }
  const ejecutar = async (texto: string, fn: () => Promise<void>) => { setPaso(texto); setError(''); try { await fn() } catch (e: any) { setError(e.message) } finally { setPaso('') } }
  const conImagen = async (f: Fila): Promise<Fila> => { if (!f.leida.campograma) return f; try { return { ...f, leida: { ...f.leida, grafico: await rasterizarDiagrama(f.leida.campograma) } } } catch { return f } }
  const leer = () => { if (l && !confirm('Se perderá lo que hayas corregido en esta propuesta. ¿Leer otra vez?')) return; ejecutar('Leyendo tu letra…', async () => {
    const r = await leerHoja(fotos, nota, todas, setPaso); const filas: Fila[] = []; for (const f of r.filas) filas.push(await conImagen(f)); setL({ ...r, filas })
  }) }
  const abrirJSON = (t = texto) => { if (l && !confirm('Se perderá lo que hayas corregido en esta propuesta. ¿Leer otra vez?')) return; ejecutar('Leyendo el JSON…', async () => {
    const d = extraerJSON(t)
    if (d?.formato === 'session-studio-copia') { const ids = await importarSesiones(d); if (ids.length > 1) avisar(`${ids.length} sesiones importadas`); marcarPendiente(false); return onAbrir(ids[0]) }
    const r = desdeJSON(d, await db.tareas.toArray()); setL({ ...r, filas: await Promise.all(r.filas.map(conImagen)) })
  }) }
  const conArchivo = async (f: File) => { const t = await f.text(); setTexto(t); abrirJSON(t) }
  const copiarInstrucciones = async () => { try { await navigator.clipboard.writeText(INSTRUCCIONES_JSON); avisar('Instrucciones copiadas: pégalas en tu IA') } catch { setError('El navegador no ha dejado copiar.') } }
  const cambiar = (u: string, p: Partial<Fila>) => setL(x => x && { ...x, filas: x.filas.map(f => (f.uid === u ? { ...f, ...p } : f)) })
  const tarea = (f: Fila, p: Partial<Tarea>) => setL(x => x && { ...x, filas: x.filas.map(y => (y.uid === f.uid ? { ...y, leida: { ...y.leida, ...p } } : y)) })
  const dibujar = (f: Fila) => ejecutar(`Dibujando «${f.leida.nombre}»…`, async () => {
    const { dibujos, error } = await dibujarFilas([f], fotos); const d = dibujos.get(f.uid); if (!d) throw new Error(error || 'No ha salido ningún dibujo. Prueba otra vez o dibújalo a mano.')
    tarea(f, { campograma: d, grafico: await rasterizarDiagrama(d) })
  })
  const guardar = async () => {
    if (!l) return
    const { sesion, nuevas } = aSesion(l), s = conHabituales(sesion)
    try { await db.transaction('rw', db.tareas, db.sesiones, async () => { await db.tareas.bulkAdd(nuevas); await db.sesiones.add(s) }) } catch (e: any) { return setError('No se pudo guardar: ' + e.message) }
    marcarPendiente(false); onAbrir(s.id)
  }
  const nNuevas = l?.filas.filter(f => !f.elegida).length ?? 0, tot = l?.filas.reduce((a, f) => a + (f.min ?? 0), 0) ?? 0, sinMin = l?.filas.filter(f => f.min == null).length ?? 0

  return (
    <div className="grid h-full content-start gap-4 overflow-y-auto p-4 lg:grid-cols-[22rem_1fr]">
      {json ? <div className="space-y-3">
        <h1 className="text-xl font-semibold">Sesión desde un JSON</h1>
        <p className="text-sm text-suave">Pega aquí el texto o el propio archivo. No usa Gemini ni envía nada fuera.</p>
        <label className="block text-sm">JSON de la sesión<textarea className="input mt-1 font-mono text-xs" rows={12} spellCheck={false} disabled={!!paso} value={texto} onChange={e => setTexto(e.target.value)} onPaste={e => { const f = e.clipboardData.files[0]; if (f) { e.preventDefault(); conArchivo(f) } }} /></label>
        <button className="btn btn-p w-full" disabled={!texto.trim() || !!paso} onClick={() => abrirJSON()}>{l ? 'Leer otra vez' : 'Crear la sesión'}</button>
        <div className="flex flex-wrap gap-2"><label className="btn cursor-pointer">Elegir archivo<input type="file" accept=".json,.sesion,.txt" className="sr-only" disabled={!!paso} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) conArchivo(f) }} /></label>
          <button className="btn" onClick={copiarInstrucciones}>Copiar instrucciones para la IA</button></div>
        <p className="text-xs text-suave">Si la sesión la has preparado con ChatGPT u otra IA, pégale esas instrucciones y te la devolverá en el formato que entiende la app, campogramas incluidos.</p>
      </div> : <div className="space-y-3">
        <h1 className="text-xl font-semibold">Sesión desde una foto</h1>
        <p className="text-sm text-suave">Haz una foto a tu hoja, aunque esté escrita deprisa. Si la sesión ocupa varias, añádelas todas.</p>
        {!listo && <p className="rounded-lg border border-aviso/40 bg-papel p-3 text-sm">Falta configurar Gemini (clave y modelo) en <b>Ajustes</b>.</p>}
        <div className="flex flex-wrap gap-2">
          <label className={'btn btn-p cursor-pointer ' + (fotos.length >= MAX || paso ? 'pointer-events-none opacity-50' : '')}><Camera size={17} aria-hidden /> Hacer foto<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={fotos.length >= MAX || !!paso} onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; anadir(f) }} /></label>
          <label className={'btn cursor-pointer ' + (fotos.length >= MAX || paso ? 'pointer-events-none opacity-50' : '')}>Elegir fotos<input type="file" accept="image/*" multiple className="sr-only" disabled={fotos.length >= MAX || !!paso} onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; anadir(f) }} /></label></div>
        {fotos.length > 0 && <ul className="grid grid-cols-2 gap-2">{fotos.map((f, i) => <li key={i} className="relative"><ImagenAmpliable src={url(f)} alt={`Hoja ${i + 1}`} className="h-40 w-full rounded-lg border border-linea object-cover" /><button className="btn absolute right-1 top-1 px-2" disabled={!!paso} aria-label={`Quitar la hoja ${i + 1}`} onClick={() => setFotos(fotos.filter((_, j) => j !== i))}>✕</button></li>)}</ul>}
        <label className="block text-sm">Aclaración (opcional)<textarea className="input mt-1" rows={2} placeholder="Ej.: es del martes, 14 jugadores; la segunda tarea es un 4 vs 3" value={nota} onChange={e => setNota(e.target.value)} /></label>
        <button className="btn btn-p w-full" disabled={!listo || !fotos.length || !!paso} onClick={leer}>{l ? 'Leer otra vez' : 'Crear la sesión'}</button>
        <p className="text-xs text-suave">Las fotos y fragmentos de tareas de tu biblioteca se envían a Google (Gemini), que en su plan gratuito puede usarlos para mejorar sus productos. Tapa los nombres de jugadores. Cada hoja gasta varias consultas de tu cuota.</p>
      </div>}
      <div className="min-w-0 space-y-3">
        {paso && <p role="status" className="rounded-lg bg-papel p-3 text-sm">{paso}{!json && ' Puede tardar un par de minutos; no cierres la app.'}</p>}
        {error && <p role="alert" className="rounded-lg border border-acento/40 bg-papel p-3 text-sm text-peligro">{error}</p>}
        {!l && !paso && <p className="rounded-2xl border border-dashed border-linea p-10 text-center text-sm text-suave">Aquí verás la sesión para repasarla antes de guardarla.</p>}
        {l && <article className="space-y-4 rounded-2xl border border-linea bg-hoja p-4">
          <div className="grid grid-cols-2 gap-2 text-xs text-suave sm:grid-cols-4">
            <label className="col-span-2 sm:col-span-4">Nombre<input className="input mt-0.5 text-lg font-semibold" value={l.nombre} onChange={e => setL({ ...l, nombre: e.target.value })} /></label>
            <label>Fecha<input type="date" className="input mt-0.5" value={l.fecha} onChange={e => e.target.value && setL({ ...l, fecha: e.target.value })} /></label>
            <label>Hora<input type="time" className="input mt-0.5" value={l.horaInicio} onChange={e => setL({ ...l, horaInicio: e.target.value })} /></label>
            {([['jugadores', 'Jugadores'], ['porteros', 'Porteros']] as const).map(([k, t]) => <label key={k}>{t}<input type="number" min="0" className="input mt-0.5" value={l[k] ?? ''} onChange={e => setL({ ...l, [k]: e.target.value === '' ? null : Math.max(0, +e.target.value) })} /></label>)}
            <label className="col-span-2 sm:col-span-4">Objetivo<input className="input mt-0.5" value={l.objetivo} onChange={e => setL({ ...l, objetivo: e.target.value })} /></label></div>
          <p className="text-sm"><b>{l.filas.length} tareas · {tot} min</b>{sinMin > 0 && <span className="text-aviso"> · {sinMin} sin minutos</span>} · {l.filas.length - nNuevas} de tu biblioteca y {nNuevas} nuevas</p>
          {(l.avisos.length > 0 || l.dudas.length > 0) && <ul className="rounded-lg bg-papel p-3 text-xs text-aviso">{[...l.avisos, ...l.dudas.map(d => 'Duda: ' + d)].map((a, i) => <li key={i}>⚠ {a}</li>)}</ul>}
          {l.bloques.map((b, bi) => l.filas.some(f => f.bloque === bi) && <section key={bi} className="rounded-xl border border-linea">
            <header className="rounded-t-xl border-b border-linea bg-papel/60 px-3 py-2"><input className="w-full bg-transparent font-bold uppercase tracking-wide" aria-label="Nombre del bloque" value={b} onChange={e => setL({ ...l, bloques: l.bloques.map((x, j) => (j === bi ? e.target.value : x)) })} /></header>
            <ul className="divide-y divide-linea">{l.filas.filter(f => f.bloque === bi).map(f => { const de = f.cands.find(c => c.id === f.elegida), v = de ?? f.leida; return <li key={f.uid} className="space-y-2 p-3">
              {f.texto && <p className="text-xs italic text-suave">En tu hoja: «{f.texto}»</p>}
              <div className="flex flex-wrap items-end gap-2"><label className="min-w-0 flex-1 basis-52 text-xs text-suave">Tarea<select className="input mt-0.5" value={f.elegida} onChange={e => cambiar(f.uid, { elegida: e.target.value, adaptacion: '' })}><option value="">Nueva: la de {json ? 'este JSON' : 'mi hoja'}</option>{f.cands.map(c => <option key={c.id} value={c.id}>Biblioteca: {c.nombre || '(sin nombre)'}{c.espacio ? ` · ${c.espacio}` : ''}</option>)}</select></label>
                <label className="w-20 text-xs text-suave">Min<input type="number" min="0" className="input mt-0.5" value={f.min ?? ''} onChange={e => cambiar(f.uid, { min: e.target.value === '' ? null : Math.max(0, +e.target.value) })} /></label>
                <button className="btn text-peligro" aria-label={`Quitar ${v.nombre}`} onClick={() => setL({ ...l, filas: l.filas.filter(x => x.uid !== f.uid) })}>✕</button></div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="space-y-1 sm:w-48 sm:shrink-0">{v.grafico ? <ImagenAmpliable src={v.grafico} alt={`Campograma de ${v.nombre}`} className="mx-auto max-h-56 w-auto rounded-lg border border-linea" /> : <PistaVacia inicial={f.leida.campograma} onGuardar={de ? undefined : (d, p) => tarea(f, { campograma: d, grafico: p })} className="mx-auto max-h-56 w-auto rounded-lg border border-linea" />}
                  {!de && <div className="flex flex-wrap gap-1"><button className="btn px-2 py-1 text-xs" disabled={!!paso || !listo} onClick={() => dibujar(f)}>{f.leida.campograma ? 'Redibujar' : 'Dibujar'}</button><button className="btn px-2 py-1 text-xs" onClick={() => setEditar(f)}>{f.leida.campograma ? 'Corregir a mano' : 'A mano'}</button></div>}
                  {!de && f.leida.campograma && dibujoCorto(f.leida, f.leida.campograma) && <p className="text-xs text-aviso">⚠ Parece que faltan jugadores.</p>}</div>
                <div className="min-w-0 flex-1 space-y-2">{de ? <><p className="line-clamp-5 whitespace-pre-wrap text-sm">{de.descripcion}</p><label className="block text-xs text-suave">{json ? 'Qué cambia respecto a la biblioteca' : 'Qué cambia en tu hoja'}<input className="input mt-0.5" value={f.adaptacion} onChange={e => cambiar(f.uid, { adaptacion: e.target.value })} /></label></>
                  : <><label className="block text-xs text-suave">Nombre<input className="input mt-0.5 font-semibold" value={f.leida.nombre} onChange={e => tarea(f, { nombre: e.target.value })} /></label>
                    <label className="block text-xs text-suave">Descripción<textarea className="input mt-0.5" rows={5} value={f.leida.descripcion} onChange={e => tarea(f, { descripcion: e.target.value })} /></label>
                    {(f.dudas.length > 0 || f.deducido.length > 0) && <ul className="rounded-lg bg-papel p-2 text-xs">{f.dudas.map((d, i) => <li key={'d' + i} className="text-aviso">⚠ Duda: {d}</li>)}{f.deducido.map((d, i) => <li key={i} className="text-suave">No estaba en la hoja: {d}</li>)}</ul>}</>}</div></div></li> })}</ul></section>)}
          <div className="flex flex-wrap items-center gap-2 border-t border-linea pt-3"><button className="btn btn-p" disabled={!!paso || !l.filas.length} onClick={guardar}>Guardar y abrir la sesión</button><button className="btn text-peligro" disabled={!!paso} onClick={() => { if (confirm('¿Descartar esta sesión?')) setL(null) }}>Descartar</button>{nNuevas > 0 && <span className="text-xs text-suave">Las {nNuevas} nuevas entran en tu biblioteca, pendientes de revisión.</span>}</div>
        </article>}
      </div>
      {editar && <EditorCampograma inicial={editar.leida.campograma} onCerrar={() => setEditar(null)} onGuardar={(d: any, p: string) => { tarea(editar, { campograma: d, grafico: p }); setEditar(null) }} />}
    </div>)
}
