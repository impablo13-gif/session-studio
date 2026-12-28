import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download } from 'lucide-react'
import { descargar, generar, nombreClub, OPC_DEF, type CabeceraSesion, type Doc, type Formato, type Opciones } from './exportar'
import { useEscape } from './useEscape'
import { useFocusTrap } from './useFocusTrap'

const FORMATOS: [Formato, string][] = [['pack', 'Sesión + carpeta de tareas (PowerPoint)'], ['pdf', 'PDF'], ['xlsx', 'Excel'], ['pptx', 'PowerPoint'], ['png', 'Imagen PNG'], ['campo', 'Campograma editable (PowerPoint)'], ['ficha', 'Hoja de tarea del club (PowerPoint)'], ['sesion', 'Hoja de sesión del club (PowerPoint)']]
const OPCIONES: [keyof Opciones, string][] = [['esquemas', 'Esquemas'], ['horas', 'Horas previstas'], ['observaciones', 'Observaciones'], ['notas', 'Adaptaciones, tiempos y notas'], ['nombres', 'Nombres de los jugadores']]
const CABECERA: [keyof CabeceraSesion, string, string][] = [['numero', 'Sesión número', 'text'], ['lugar', 'Lugar', 'text'], ['fecha', 'Fecha', 'date'], ['hora', 'Hora', 'time']]
const guardadas = (): Opciones => ({ ...OPC_DEF, ...JSON.parse(localStorage.getItem('ss.exportOpc') || '{}'), nombres: false }) // los nombres se activan cada vez

/** Botón "Exportar…": elige formato y contenido, previsualiza y descarga. `doc` se calcula al abrir para usar los datos actuales. */
const DEL_CLUB: Formato[] = ['campo', 'ficha', 'sesion', 'pack'] // con vuestro modelo: siempre completos
export default function BotonesExportar({ doc }: { doc: () => Doc }) {
  const [abierto, setAbierto] = useState(false)
  return <>
    <button className="btn btn-icono no-print" onClick={() => setAbierto(true)} aria-label="Exportar"><Download size={17} aria-hidden /><span className="hidden md:inline">Exportar…</span></button>
    {abierto && createPortal(<Modal d={doc()} onClose={() => setAbierto(false)} />, document.body)}
  </>
}

function Modal({ d, onClose }: { d: Doc; onClose: () => void }) {
  const [f, setF] = useState<Formato>(d.sesion ? 'pack' : 'pdf'), [o, setO] = useState<Opciones>(guardadas), [cab, setCab] = useState(d.sesion)
  const [vista, setVista] = useState<{ url: string; nombre: string; blob: Blob; doc: Doc; extra?: { blob: Blob; nombre: string } } | null>(null)
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEscape(onClose); useFocusTrap(ref)
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista.url) }, [vista])
  useEffect(() => { setVista(null) }, [f, o, cab]) // cualquier cambio invalida la vista previa
  const cambiar = (k: keyof Opciones, v: boolean) => { const n = { ...o, [k]: v }; setO(n); localStorage.setItem('ss.exportOpc', JSON.stringify(n)) }
  const preparar = async () => {
    setOcupado(true); setError('')
    try { const r = await generar({ ...d, sesion: cab }, f, o); const v = { ...r, url: URL.createObjectURL(r.blob) }; setVista(v); return v } catch (e: any) { setError(`No se pudo generar ${f === 'pack' ? 'la sesión' : 'el ' + f.toUpperCase()}: ${e?.message ?? e}`) } finally { setOcupado(false) }
  }
  const bajar = async () => { const v = vista ?? (await preparar()); if (!v) return; descargar(v.blob, v.nombre)
    const x = v.extra; if (x) setTimeout(() => descargar(x.blob, x.nombre), 800) } // a la vez, algunos móviles pierden el segundo
  const filas = (vista?.doc ?? d).bloques.flatMap(b => b.tareas.map(t => ({ b: b.nombre, ...t })))
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-pizarra/70 p-3 no-print" role="dialog" aria-modal="true" aria-label="Exportar">
      <div ref={ref} className="card flex max-h-full w-full max-w-4xl flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b border-linea p-4"><h2 className="mr-auto text-2xl">Exportar «{d.titulo}»</h2><button className="btn" onClick={onClose}>Cerrar</button></header>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[15rem_1fr]">
          <div className="space-y-4">
            <fieldset><legend className="mb-1 text-sm font-semibold">Formato</legend><div className="space-y-1">{FORMATOS.filter(([k]) => (k !== 'sesion' && k !== 'pack') || d.sesion).map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="radio" name="fmt" checked={f === k} onChange={() => setF(k)} />{l}</label>)}</div></fieldset>
            {cab && <fieldset><legend className="mb-1 text-sm font-semibold">Cabecera y nombre del archivo</legend><div className="grid grid-cols-2 gap-2 md:grid-cols-1">{CABECERA.filter(([k]) => k === 'numero' || f === 'sesion' || f === 'pack').map(([k, l, ty]) => <label key={k} className="text-xs text-suave">{l}<input type={ty} className="input" value={cab[k]} onFocus={e => { if (k === 'numero') e.target.select() }} onChange={e => setCab({ ...cab, [k]: e.target.value })} /></label>)}</div><p className="mt-1 text-xs text-suave">Archivo: <b>{nombreClub(cab)}</b></p></fieldset>}
            <fieldset><legend className="mb-1 text-sm font-semibold">Incluir</legend><div className="space-y-1">{OPCIONES.filter(([k]) => k !== 'nombres' || d.parrafos.some(p => p[0] === 'Asistentes')).map(([k, l]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={o[k]} disabled={(f === 'xlsx' && k === 'esquemas') || DEL_CLUB.includes(f)} onChange={e => cambiar(k, e.target.checked)} />{l}</label>)}</div>{f === 'xlsx' && <p className="mt-1 text-xs text-suave">El Excel no lleva imágenes.</p>}</fieldset>
            <div className="flex flex-col gap-2"><button className="btn" onClick={preparar} disabled={ocupado}>{ocupado ? 'Generando…' : 'Previsualizar'}</button><button className="btn btn-p" onClick={bajar} disabled={ocupado}>Descargar {f === 'pack' ? 'los 2 archivos' : DEL_CLUB.includes(f) ? 'PPTX' : f.toUpperCase()}</button></div>
            {error && <p role="alert" className="text-sm text-peligro">{error}</p>}
          </div>
          <div className="min-h-64 overflow-hidden rounded-xl bg-papel" aria-live="polite">
            {!vista ? <p className="grid h-full place-items-center p-6 text-center text-sm text-suave">Pulsa «Previsualizar» para ver cómo quedará.</p>
              : f === 'pdf' ? <iframe src={vista.url} title="Vista previa del PDF" className="h-[60vh] w-full bg-white" />
              : f === 'png' ? <div className="max-h-[60vh] overflow-auto p-2"><img src={vista.url} alt="Vista previa de la imagen" className="w-full rounded" /></div>
              : <div className="max-h-[60vh] overflow-auto p-3 text-sm">{vista.extra && <div className="mb-3 flex flex-wrap items-center gap-2"><span className="w-full text-suave">Si solo te ha llegado uno, bájalos por separado:</span>{[vista, vista.extra].map((x, i) => <button key={x.nombre} className="btn" onClick={() => descargar(x.blob, x.nombre)}>{i ? 'Carpeta de tareas (ZIP)' : 'Sesión (PowerPoint)'}</button>)}</div>}
                <p className="mb-2 text-suave">{f === 'pack' ? `Dos archivos con vuestro modelo: la hoja de sesión y una carpeta comprimida con ${filas.length} PowerPoint, uno por tarea.` : f === 'ficha' ? `${filas.length} hojas de tarea, una por página, con vuestro modelo.` : f === 'sesion' ? `Hoja de sesión con cabecera y ${filas.length} tareas por partes, con vuestro modelo.` : f === 'campo' ? `${filas.length} diapositivas, una por tarea, con la pista del club y la caja de herramientas al lado.` : f === 'pptx' ? `${filas.length + 1} diapositivas: portada y una por tarea.` : `${filas.length} filas, una por tarea. Se abrirá en Excel.`}</p>
                <ol className="space-y-1">{filas.map((r, i) => <li key={i} className="rounded-lg bg-hoja px-3 py-1.5"><b>{r.hora ? r.hora + ' · ' : ''}{r.nombre}</b> <span className="text-suave">{r.b}{r.min != null && ` · ${r.min}'`}{f === 'pptx' && r.img && ' · con esquema'}</span></li>)}</ol></div>}
          </div>
        </div>
      </div>
    </div>)
}
