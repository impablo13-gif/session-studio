import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { copiarAhora, descargarCopia, faltaCopia, posponerCopia, situacionCopia } from './autocopia'
import { avisar } from './toast'

/** Recordatorio discreto en Sesiones: hay cambios sin copia desde hace días o la copia automática se ha parado. */
export default function AvisoCopia() {
  const st = useLiveQuery(situacionCopia, []), [ocupado, setOcupado] = useState(false)
  const motivo = st && faltaCopia(st); if (!motivo) return null
  const hacer = async () => {
    setOcupado(true)
    try { if (motivo === 'parada') { if (!(await copiarAhora(true))) throw new Error('sin permiso'); avisar('Copia guardada en tu carpeta') } else { await descargarCopia(); avisar('Copia descargada') } }
    catch { avisar('No se pudo guardar en la carpeta. Revisa la copia automática en Ajustes o descarga una copia.') } finally { setOcupado(false) }
  }
  return <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-balon bg-balon/10 px-3 py-2 text-sm">
    <span className="min-w-0 flex-1 basis-52">{motivo === 'parada' ? 'La copia automática está parada: no se puede escribir en tu carpeta o el navegador pide permiso otra vez.' : st.ultima ? `Hay cambios y la última copia es de hace ${Math.floor((Date.now() - st.ultima) / 864e5)} días.` : 'Todavía no has hecho ninguna copia de seguridad.'}</span>
    <button className="btn" disabled={ocupado} onClick={hacer}>{motivo === 'parada' ? 'Reanudar copia' : 'Hacer copia'}</button><button className="btn !border-0 !bg-transparent" onClick={() => posponerCopia()}>Más tarde</button></div>
}
