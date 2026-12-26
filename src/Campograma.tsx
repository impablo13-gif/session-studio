import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import EditorCampograma from './campograma/Editor'
import { anadirASesion, db, nuevaTarea, uid, type Tarea } from './db'
import { docDeTarea, exportar, type Formato } from './exportar'
import { SECCIONES } from './seccion'
import { avisar } from './toast'
import { conHabituales } from './habituales'

const vacia = () => ({ id: uid(), seccion: 'PARTE PRINCIPAL', duracionMin: null as number | null, nombre: '', descripcion: '', objetivos: '' })
const BORRADOR = 'ss.campograma'

/** Crear una tarea en una pantalla: se dibuja el campograma, se rellena la ficha del club y se guarda o se descarga. */
export default function Campograma() {
  // El borrador sobrevive a cambiar de pestaña o cerrar la app.
  const [f, setF] = useState<ReturnType<typeof vacia> & { campograma?: any; grafico?: string | null }>(() => JSON.parse(localStorage.getItem(BORRADOR) || 'null') ?? vacia())
  const [editor, setEditor] = useState(false), [destino, setDestino] = useState('')
  const sesiones = useLiveQuery(() => db.sesiones.orderBy('modificada').reverse().filter(s => !s.plantilla).limit(10).toArray(), []) ?? []
  const set = (p: Partial<typeof f>) => setF(a => { const n = { ...a, ...p }; try { localStorage.setItem(BORRADOR, JSON.stringify(n)) } catch { avisar('No se pudo guardar el borrador') } return n })
  const tarea = (): Tarea => nuevaTarea({ ...f, grafico: f.grafico ?? null })
  const completa = !!(f.nombre.trim() || f.grafico)

  const guardar = async () => {
    const t = tarea()
    await db.tareas.put(t)
    if (destino) { const r = await anadirASesion(t, destino, conHabituales); avisar(r.mensaje, r.deshacer) } else avisar(`Tarea «${t.nombre || 'sin nombre'}» guardada en la biblioteca`)
  }
  const bajar = (formato: Formato) => exportar(docDeTarea(tarea()), formato).catch(e => avisar(`No se pudo generar el PowerPoint: ${e.message}`))
  const nueva = () => { const previa = f; localStorage.removeItem(BORRADOR); setF(vacia()); setDestino(''); avisar('Ficha en blanco', () => set(previa)) }

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="flex items-center gap-3"><h1 className="mr-auto text-3xl">Campograma</h1><button className="btn" onClick={nueva}>Nueva en blanco</button></header>
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card space-y-3 p-4" aria-label="Campograma">
            {f.grafico ? <img src={f.grafico} alt="Campograma de la tarea" className="w-full rounded-lg border border-linea" />
              : <p className="grid aspect-[2/1] place-items-center rounded-lg border border-dashed border-linea text-sm text-suave">Todavía sin dibujo</p>}
            <button className="btn btn-p w-full" onClick={() => setEditor(true)}>{f.grafico ? 'Editar campograma' : 'Dibujar campograma'}</button>
          </section>
          <section className="card space-y-3 p-4" aria-label="Ficha de la tarea">
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <label className="text-sm font-semibold">Parte<select className="input mt-1" value={f.seccion} onChange={e => set({ seccion: e.target.value })}>{SECCIONES.filter(Boolean).map(s => <option key={s}>{s}</option>)}</select></label>
              <label className="text-sm font-semibold">Minutos<input className="input mt-1" type="number" min={0} value={f.duracionMin ?? ''} onChange={e => set({ duracionMin: e.target.value ? Number(e.target.value) : null })} /></label>
            </div>
            <label className="block text-sm font-semibold">Título<input className="input mt-1" value={f.nombre} onChange={e => set({ nombre: e.target.value })} placeholder="3 vs 3 + 2 comodines…" /></label>
            <label className="block text-sm font-semibold">Descripción<textarea className="input mt-1" rows={6} value={f.descripcion} onChange={e => set({ descripcion: e.target.value })} /></label>
            <label className="block text-sm font-semibold">Objetivos<textarea className="input mt-1" rows={2} value={f.objetivos} onChange={e => set({ objetivos: e.target.value })} /></label>
          </section>
        </div>
        <section className="card flex flex-wrap items-end gap-2 p-4" aria-label="Guardar y descargar">
          <label className="text-sm font-semibold">Añadir a sesión<select className="input mt-1" value={destino} onChange={e => setDestino(e.target.value)}><option value="">Solo en la biblioteca</option><option value="nueva">Sesión nueva</option>{sesiones.map(s => <option key={s.id} value={s.id}>{s.nombre || 'Sin nombre'} {s.fecha}</option>)}</select></label>
          <button className="btn btn-p" onClick={guardar} disabled={!completa}>Guardar tarea</button>
          <button className="btn md:ml-auto" onClick={() => bajar('ficha')} disabled={!completa}>Descargar hoja de tarea</button>
          <button className="btn" onClick={() => bajar('campo')} disabled={!f.campograma}>Descargar campograma editable</button>
          {!completa && <p className="w-full text-xs text-suave">Pon un título o dibuja el campograma para guardar.</p>}
        </section>
      </div>
      {editor && <EditorCampograma inicial={f.campograma} onCerrar={() => setEditor(false)} onGuardar={(d, png) => { set({ campograma: d, grafico: png }); setEditor(false) }} />}
    </div>)
}
