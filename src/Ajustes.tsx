import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { limpiarTexto, CAMPOS_TEXTO } from './limpieza'
import { db, guardarTarea, exportarTodo, importarBiblioteca, validarCopia, marcarBorrada } from './db'
import { planJuntar, datosLocales, aplicarJuntar, deshacerJuntar } from './juntar'
import ConfigGemini from './ConfigGemini'
import { exportarBibliotecaExcel, leerMarca, type Marca } from './exportar'
import { copiarAhora, elegirCarpeta, estadoCopia, quitarCarpeta, soportada } from './autocopia'

export default function Ajustes() {
  const n = useLiveQuery(() => db.tareas.count(), [])
  const [msg, setMsg] = useState('')
  const [marca, setMarca] = useState<Marca>(leerMarca())
  const [copia, setCopia] = useState<Awaited<ReturnType<typeof estadoCopia>>>(null)
  const [offline, setOffline] = useState('')
  const [limp, setLimp] = useState<{ ids: string[]; ejemplo: { nombre: string; antes: string; despues: string } | null } | null>(null)
  const cambiaria = (t: any) => CAMPOS_TEXTO.some(k => typeof t[k] === 'string' && limpiarTexto(t[k]) !== t[k])
  const revisarLimpieza = async () => { const ts = (await db.tareas.toArray()).filter(cambiaria); const e = ts[0]; setLimp({ ids: ts.map(t => t.id), ejemplo: e ? { nombre: e.nombre || '(sin nombre)', antes: e.descripcion.slice(0, 260), despues: limpiarTexto(e.descripcion).slice(0, 260) } : null }) }
  const aplicarLimpieza = async () => { if (!limp) return; let n = 0; for (const t of await db.tareas.bulkGet(limp.ids)) { if (!t) continue; const c: any = { ...t }; for (const k of CAMPOS_TEXTO) if (typeof c[k] === 'string') c[k] = limpiarTexto(c[k]); await guardarTarea(c, 'limpieza de texto'); n++ } setLimp(null); setMsg(`Texto limpiado en ${n} tareas. Cada una conserva su versión anterior en el historial.`) }
  useEffect(() => { estadoCopia().then(setCopia) }, [])
  const guardarMarca = (p: Partial<Marca>) => { const m = { ...marca, ...p }; setMarca(m); localStorage.setItem('ss.marca', JSON.stringify(m)) }
  const logo = (f: File) => { const r = new FileReader(); r.onload = () => guardarMarca({ logo: r.result as string }); r.readAsDataURL(f) }
  // El service worker guarda en caché toda respuesta del mismo origen, así que basta con pedir cada imagen una vez.
  const descargarOffline = async () => {
    const rutas = (await db.tareas.toArray()).map(t => t.grafico).filter((g): g is string => !!g && !g.startsWith('data:')); let n = 0, fallos = 0
    for (const r of rutas) { try { (await fetch(r)).ok || fallos++ } catch { fallos++ } setOffline(`Guardando imágenes… ${++n}/${rutas.length}`) }
    setOffline(fallos ? `Listo con ${fallos} imágenes que no se pudieron guardar.` : `Listo: ${rutas.length} imágenes disponibles sin conexión.`)
  }
  const imp = async () => { const r = await importarBiblioteca(); setMsg(r.nuevas ? `Añadidas ${r.nuevas} tareas nuevas (de ${r.total}).` : 'No hay tareas nuevas: nada que añadir. Tus ediciones no se tocan.') }
  const exp = async () => { const b = new Blob([JSON.stringify(await exportarTodo(), null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `session-studio-copia-${new Date().toISOString().slice(0, 10)}.json`; a.click() }
  const rest = async (file: File) => {
    try {
      const c = validarCopia(JSON.parse(await file.text()))
      if (!confirm(`Se añadirán o actualizarán ${c.tareas.length} tareas y ${c.sesiones.length} sesiones${c.descartadas ? ` (${c.descartadas} elementos dañados se omitirán)` : ''}. No se borra nada existente. ¿Continuar?`)) return
      await db.tareas.bulkPut(c.tareas); await db.sesiones.bulkPut(c.sesiones); await db.historial.bulkAdd(c.historial); for (const x of [...c.tareas, ...c.sesiones]) await marcarBorrada(x.id, false); setMsg(`Copia restaurada${c.descartadas ? `; ${c.descartadas} elementos dañados omitidos` : ''}.`)
    } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const puedeDeshacer = useLiveQuery(async () => !!(await db.ajustes.get('antesDeJuntar')), [])
  const enviarDatos = async () => {
    const nombre = `session-studio-${new Date().toISOString().slice(0, 10)}.json`
    const file = new File([JSON.stringify(await exportarTodo())], nombre, { type: 'application/json' })
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return } } catch (e: any) { if (e?.name === 'AbortError') return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = nombre; a.click(); setMsg('Archivo descargado: pásalo al otro dispositivo (correo, WhatsApp o Drive) y júntalo allí.')
  }
  const juntar = async (file: File) => {
    try {
      const p = planJuntar(await datosLocales(), validarCopia(JSON.parse(await file.text())))
      const quitan = p.quitarSesiones.length + p.quitarTareas.length
      if (!p.sesiones.length && !p.tareas.length && !quitan) { setMsg('No hay nada más nuevo en ese archivo.'); return }
      if (!confirm(`Del otro dispositivo llegan ${p.sesiones.length} sesiones y ${p.tareas.length} tareas nuevas o más recientes${quitan ? `, y se quitan ${p.quitarSesiones.length} sesiones y ${p.quitarTareas.length} tareas que borraste allí` : ''}. Si algo cambió en los dos, se queda lo más reciente. Podrás deshacerlo. ¿Continuar?`)) return
      await aplicarJuntar(p); setMsg('Datos juntados.')
    } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const deshacerUnion = async () => { if (!confirm('Se vuelve a como estaba antes de la última unión. Lo que hayas cambiado después en esas sesiones o tareas se pierde. ¿Continuar?')) return; setMsg((await deshacerJuntar()) ? 'Unión deshecha.' : 'No hay nada que deshacer.') }
  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto max-w-2xl space-y-8 p-4 sm:p-8">
      <h1 className="text-4xl">Ajustes</h1>
      <section className="space-y-2"><h2 className="text-xl">Biblioteca de tareas</h2>
        <p className="text-sm text-suave">{n ?? '…'} tareas guardadas en este navegador. Importar solo añade tareas que no existan; nunca sobrescribe lo que hayas editado.</p>
        <button className="btn" onClick={imp}>Importar / completar desde la extracción de Dropbox</button>
        <button className="btn ml-2" onClick={async () => exportarBibliotecaExcel(await db.tareas.toArray())}>Exportar biblioteca a Excel</button></section>
      <section className="space-y-2"><h2 className="text-xl">Copia de seguridad</h2>
        <p className="text-sm text-suave">Los datos viven solo en este navegador: haz copias con regularidad.</p>
        <div className="flex gap-2"><button className="btn" onClick={exp}>Descargar copia (JSON)</button>
          <label className="btn cursor-pointer">Restaurar copia<input type="file" accept=".json" hidden onChange={e => e.target.files?.[0] && rest(e.target.files[0])} /></label></div></section>
      <section className="space-y-2"><h2 className="text-xl">Ordenador y móvil</h2>
        <p className="text-sm text-suave">Envía los datos de un dispositivo y júntalos en el otro. No se sustituye todo: de cada sesión y tarea se queda la versión más reciente. Para dejarlos iguales, repítelo en sentido contrario.</p>
        <div className="flex flex-wrap gap-2"><button className="btn btn-p" onClick={enviarDatos}>Enviar mis datos</button>
          <label className="btn cursor-pointer">Juntar un archivo recibido<input type="file" accept=".json" hidden onChange={e => { e.target.files?.[0] && juntar(e.target.files[0]); e.target.value = '' }} /></label>
          {puedeDeshacer && <button className="btn" onClick={deshacerUnion}>Deshacer la última unión</button>}</div></section>
      <section className="space-y-2"><h2 className="text-xl">Limpiar textos importados</h2>
        <p className="text-sm text-suave">Une líneas cortadas, pega la numeración a su texto y quita viñetas sueltas en toda la biblioteca. Primero ves cuántas tareas cambiarían.</p>
        <button className="btn" onClick={revisarLimpieza}>Buscar textos rotos</button>
        {limp && (limp.ids.length === 0 ? <p className="text-sm">No hay textos que limpiar.</p> : <div className="space-y-2 rounded-xl bg-papel p-3 text-sm"><p><b>{limp.ids.length}</b> tareas cambiarían. Ejemplo: <b>{limp.ejemplo?.nombre}</b></p>
          <div className="grid gap-2 sm:grid-cols-2"><pre className="whitespace-pre-wrap rounded bg-hoja p-2 text-xs">{limp.ejemplo?.antes}</pre><pre className="whitespace-pre-wrap rounded bg-hoja p-2 text-xs">{limp.ejemplo?.despues}</pre></div>
          <div className="flex gap-2"><button className="btn btn-p" onClick={aplicarLimpieza}>Limpiar {limp.ids.length} tareas</button><button className="btn" onClick={() => setLimp(null)}>Cancelar</button></div></div>)}</section>
      <section className="space-y-2"><h2 className="text-xl">Copia automática</h2>
        {!soportada() ? <p className="text-sm text-suave">Tu navegador no permite elegir una carpeta (usa Chrome o Edge). Mientras tanto, descarga copias a mano.</p> : <>
          <p className="text-sm text-suave">Guarda un archivo de copia en una carpeta de tu ordenador (por ejemplo dentro de Dropbox o Drive) cada minuto en que haya cambios.</p>
          {copia ? <p className="text-sm">Carpeta: <b>{copia.carpeta}</b>{copia.ultima && ` · última copia ${new Date(copia.ultima).toLocaleString('es-ES')}`}{!copia.permiso && <span className="text-aviso"> · el navegador pide permiso de nuevo</span>}</p> : <p className="text-sm text-suave">Sin carpeta elegida.</p>}
          <div className="flex flex-wrap gap-2"><button className="btn btn-p" onClick={async () => { try { await elegirCarpeta(); setCopia(await estadoCopia()); setMsg('Copia automática activada.') } catch { /* cancelado */ } }}>{copia ? 'Cambiar carpeta' : 'Elegir carpeta'}</button>
            {copia && <button className="btn" onClick={async () => { setMsg((await copiarAhora(true)) ? 'Copia guardada.' : 'No se pudo guardar: concede permiso a la carpeta.'); setCopia(await estadoCopia()) }}>Copiar ahora</button>}
            {copia && <button className="btn text-peligro" onClick={async () => { await quitarCarpeta(); setCopia(null) }}>Desactivar</button>}</div></>}</section>
      <section className="space-y-2"><h2 className="text-xl">Uso sin conexión</h2>
        <p className="text-sm text-suave">Descarga todos los esquemas de la biblioteca para trabajar en el pabellón sin cobertura (unos 40 MB).</p>
        <button className="btn" onClick={descargarOffline}>Guardar imágenes para usar sin conexión</button>{offline && <p role="status" className="text-sm">{offline}</p>}</section>
      <section className="space-y-2"><h2 className="text-xl">Marca del club</h2>
        <p className="text-sm text-suave">Se aplica a los PDF, Excel, PowerPoint y PNG que exportes.</p>
        <div className="flex flex-wrap items-end gap-3"><label className="text-sm">Nombre del club<input className="input mt-0.5" value={marca.club} onChange={e => guardarMarca({ club: e.target.value })} placeholder="Noia Portus Apostoli" /></label>
          <label className="text-sm">Color<input type="color" className="mt-0.5 block h-10 w-16 rounded-lg border border-linea" value={marca.color} onChange={e => guardarMarca({ color: e.target.value })} /></label>
          <label className="btn cursor-pointer">{marca.logo ? 'Cambiar escudo' : 'Subir escudo'}<input type="file" accept="image/*" hidden onChange={e => e.target.files?.[0] && logo(e.target.files[0])} /></label>
          {marca.logo && <><img src={marca.logo} alt="Escudo" className="h-10" /><button className="btn text-peligro" onClick={() => guardarMarca({ logo: '' })}>Quitar</button></>}</div></section>
      <ConfigGemini />
      {msg && <p role="status" className="rounded-lg bg-papel p-3 text-sm">{msg}</p>}
    </div></div>)
}
