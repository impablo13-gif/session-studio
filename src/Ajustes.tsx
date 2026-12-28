import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { hoyISO } from './fecha'
import { limpiarTexto, CAMPOS_TEXTO } from './limpieza'
import { db, leerPlantel, guardarTarea, exportarTodo, importarBiblioteca, validarCopia } from './db'
import { planJuntar, planRestaurar, restaurarExacta, datosLocales, aplicarJuntar, deshacerJuntar } from './juntar'
import { escribirLista, guardarPlantel, leerLista } from './plantel'
import { avisar } from './toast'
import { guardarHabituales, HABITUALES, leerHabituales } from './habituales'
import ConfigGemini from './ConfigGemini'
import { exportarBibliotecaExcel, leerMarca, type Marca } from './exportar'
import { copiaHecha, copiarAhora, descargarCopia, elegirCarpeta, estadoCopia, quitarCarpeta, soportada } from './autocopia'

export default function Ajustes() {
  const n = useLiveQuery(() => db.tareas.count(), [])
  const [msg, setMsg] = useState('')
  const [marca, setMarca] = useState<Marca>(leerMarca())
  const [copia, setCopia] = useState<Awaited<ReturnType<typeof estadoCopia>>>(null)
  const plantel = useLiveQuery(leerPlantel, []) ?? [], [lista, setLista] = useState<string | null>(null), [comparte, setComparte] = useState(() => localStorage.getItem('ss.compartirNombres') === '1')
  const [fijo, setFijo] = useState<boolean | null>(null)
  const [hab, setHab] = useState(leerHabituales)
  const [offline, setOffline] = useState('')
  const [limp, setLimp] = useState<{ ids: string[]; ejemplo: { nombre: string; antes: string; despues: string } | null } | null>(null)
  const cambiaria = (t: any) => CAMPOS_TEXTO.some(k => typeof t[k] === 'string' && limpiarTexto(t[k]) !== t[k])
  const revisarLimpieza = async () => { const ts = (await db.tareas.toArray()).filter(cambiaria); const e = ts[0]; setLimp({ ids: ts.map(t => t.id), ejemplo: e ? { nombre: e.nombre || '(sin nombre)', antes: e.descripcion.slice(0, 260), despues: limpiarTexto(e.descripcion).slice(0, 260) } : null }) }
  const aplicarLimpieza = async () => { if (!limp) return; let n = 0; for (const t of await db.tareas.bulkGet(limp.ids)) { if (!t) continue; const c: any = { ...t }; for (const k of CAMPOS_TEXTO) if (typeof c[k] === 'string') c[k] = limpiarTexto(c[k]); await guardarTarea(c, 'limpieza de texto'); n++ } setLimp(null); setMsg(`Texto limpiado en ${n} tareas. Cada una conserva su versión anterior en el historial.`) }
  useEffect(() => { estadoCopia().then(setCopia); navigator.storage?.persisted?.().then(setFijo) }, [])
  const guardarMarca = (p: Partial<Marca>) => { const m = { ...marca, ...p }; setMarca(m); localStorage.setItem('ss.marca', JSON.stringify(m)) }
  const logo = (f: File) => { const r = new FileReader(); r.onload = () => guardarMarca({ logo: r.result as string }); r.readAsDataURL(f) }
  // El service worker guarda en caché toda respuesta del mismo origen, así que basta con pedir cada imagen una vez.
  const descargarOffline = async () => {
    const rutas = (await db.tareas.toArray()).map(t => t.grafico).filter((g): g is string => !!g && !g.startsWith('data:')); let n = 0, fallos = 0
    for (const r of rutas) { try { (await fetch(r)).ok || fallos++ } catch { fallos++ } setOffline(`Guardando imágenes… ${++n}/${rutas.length}`) }
    setOffline(fallos ? `Listo con ${fallos} imágenes que no se pudieron guardar.` : `Listo: ${rutas.length} imágenes disponibles sin conexión.`)
  }
  const imp = async () => { const r = await importarBiblioteca(); setMsg(r.nuevas ? `Añadidas ${r.nuevas} tareas nuevas (de ${r.total}).` : 'No hay tareas nuevas: nada que añadir. Tus ediciones no se tocan.') }
  const rest = async (file: File, exacta: boolean) => {
    try {
      const c = validarCopia(JSON.parse(await file.text())), local = await datosLocales(), dan = c.descartadas ? ` Se omiten ${c.descartadas} elementos dañados.` : ''
      if (exacta) {
        if (!confirm(`Todo quedará como en la copia: ${c.sesiones.length} sesiones y ${c.tareas.length} tareas. Se quitará lo que hayas creado o cambiado después (ahora hay ${local.sesiones.length} sesiones y ${local.tareas.length} tareas).${dan} Podrás deshacerlo. ¿Continuar?`)) return
        await restaurarExacta(c); setMsg('La app está ahora como en la copia.'); return
      }
      const p = planRestaurar(local, c)
      if (!p.sesiones.length && !p.tareas.length && !p.cambianObjetivos) { setMsg('No hay nada que recuperar: lo que tienes es igual o más reciente que la copia.'); return }
      if (!confirm(`Se recuperan ${p.sesiones.length} sesiones y ${p.tareas.length} tareas que faltan aquí o están más al día en la copia${p.cambianObjetivos ? ', y objetivos de la semana' : ''}. Lo que tengas más reciente no cambia.${dan} Podrás deshacerlo. ¿Continuar?`)) return
      await aplicarJuntar(p); setMsg('Copia restaurada.')
    } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const puedeDeshacer = useLiveQuery(async () => !!(await db.ajustes.get('antesDeJuntar')), [])
  const enviarDatos = async () => {
    const nombre = `session-studio-${hoyISO()}.json`
    const file = new File([JSON.stringify(await exportarTodo())], nombre, { type: 'application/json' })
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); await copiaHecha(); return } } catch (e: any) { if (e?.name === 'AbortError') return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = nombre; a.click(); await copiaHecha(); setMsg('Archivo descargado: pásalo al otro dispositivo (correo, WhatsApp o Drive) y júntalo allí.')
  }
  const juntar = async (file: File) => {
    try {
      const p = planJuntar(await datosLocales(), validarCopia(JSON.parse(await file.text())))
      const quitan = p.quitarSesiones.length + p.quitarTareas.length
      if (!p.sesiones.length && !p.tareas.length && !quitan && !p.cambianObjetivos) { setMsg('No hay nada más nuevo en ese archivo.'); return }
      if (!confirm(`Del otro dispositivo llegan ${p.sesiones.length} sesiones y ${p.tareas.length} tareas nuevas o más recientes${quitan ? `, y se quitan ${p.quitarSesiones.length} sesiones y ${p.quitarTareas.length} tareas que borraste allí` : ''}${p.cambianObjetivos ? ', y objetivos de la semana' : ''}. Si algo cambió en los dos, se queda lo más reciente. Podrás deshacerlo. ¿Continuar?`)) return
      await aplicarJuntar(p); setMsg('Datos juntados.')
    } catch (e: any) { setMsg('Error: ' + e.message) }
  }
  const deshacerUnion = async () => { if (!confirm('Se vuelve a como estaba antes de la última unión o restauración. Lo que hayas cambiado después en esas sesiones o tareas se pierde. ¿Continuar?')) return; setMsg((await deshacerJuntar()) ? 'Hecho: todo está como antes.' : 'No hay nada que deshacer.') }
  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto max-w-2xl space-y-8 p-4 sm:p-8">
      <h1 className="text-4xl">Ajustes</h1>
      <section className="space-y-2"><h2 className="text-xl">Biblioteca de tareas</h2>
        <p className="text-sm text-suave">{n ?? '…'} tareas guardadas en este navegador. Importar solo añade tareas que no existan; nunca sobrescribe lo que hayas editado.</p>
        <button className="btn" onClick={imp}>Importar / completar desde la extracción de Dropbox</button>
        <button className="btn ml-2" onClick={async () => exportarBibliotecaExcel(await db.tareas.toArray())}>Exportar biblioteca a Excel</button></section>
      <section className="space-y-2"><h2 className="text-xl">Datos habituales</h2>
        <p className="text-sm text-suave">Rellenan cada sesión nueva. Puedes cambiarlos después en cada una; las que ya existen no se tocan.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{HABITUALES.map(([k, l, ty]) => <label key={k} className="flex flex-col justify-end text-xs text-suave">{l}<input type={ty} min={ty === 'number' ? 0 : undefined} className="input mt-0.5" value={hab[k] ?? ''} onChange={e => { const n = { ...hab, [k]: ty === 'number' ? (e.target.value === '' ? null : Math.max(0, +e.target.value)) : e.target.value }; setHab(n); guardarHabituales(n) }} /></label>)}</div></section>
      <section className="space-y-2"><h2 className="text-xl">Jugadores</h2>
        <p className="text-sm text-suave">Opcional, para pasar lista y hacer equipos. Uno por línea; añade (P) a los porteros. Los nombres se quedan en este dispositivo, pero van en la copia de seguridad y en «Enviar mis datos».</p>
        <textarea className="input" rows={6} aria-label="Jugadores, uno por línea" placeholder={'Nombre\nNombre (P)'} value={lista ?? escribirLista(plantel)} onChange={e => setLista(e.target.value)} />
        {lista != null && <button className="btn btn-p" onClick={async () => { const p = leerLista(lista, plantel); await guardarPlantel(p); setLista(null); avisar(`Lista guardada: ${p.length} jugadores`, () => guardarPlantel(plantel)) }}>Guardar lista</button>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={comparte} onChange={e => { setComparte(e.target.checked); localStorage.setItem('ss.compartirNombres', e.target.checked ? '1' : '') }} />Incluir nombres al compartir una sesión (.sesion)</label></section>
      <section className="space-y-2"><h2 className="text-xl">Copia de seguridad</h2>
        <p className="text-sm text-suave">Los datos viven solo en este navegador: haz copias con regularidad.{plantel.length > 0 && ' La copia incluye los nombres de tus jugadores: guárdala en un sitio privado.'}</p>
        <div className="flex gap-2"><button className="btn" onClick={descargarCopia}>Descargar copia (JSON)</button>
          <label className="btn cursor-pointer">Restaurar copia<input type="file" accept=".json" hidden onChange={e => { e.target.files?.[0] && rest(e.target.files[0], false); e.target.value = '' }} /></label></div>
        <details className="text-sm"><summary className="cursor-pointer py-1 text-acento">Volver exactamente a una copia</summary><p className="mb-2 text-suave">Sustituye todo lo que hay en este dispositivo, también lo más reciente. Úsalo solo si algo se ha estropeado.</p>
          <label className="btn cursor-pointer text-peligro">Elegir copia y sustituir todo<input type="file" accept=".json" hidden onChange={e => { e.target.files?.[0] && rest(e.target.files[0], true); e.target.value = '' }} /></label></details></section>
      <section className="space-y-2"><h2 className="text-xl">Ordenador y móvil</h2>
        <p className="text-sm text-suave">Envía los datos de un dispositivo y júntalos en el otro. No se sustituye todo: de cada sesión y tarea se queda la versión más reciente. Para dejarlos iguales, repítelo en sentido contrario.</p>
        <div className="flex flex-wrap gap-2"><button className="btn btn-p" onClick={enviarDatos}>Enviar mis datos</button>
          <label className="btn cursor-pointer">Juntar un archivo recibido<input type="file" accept=".json" hidden onChange={e => { e.target.files?.[0] && juntar(e.target.files[0]); e.target.value = '' }} /></label>
          {puedeDeshacer && <button className="btn" onClick={deshacerUnion}>Deshacer la última unión o restauración</button>}</div></section>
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
            {copia && <button className="btn" onClick={async () => { setMsg((await copiarAhora(true).catch(() => false)) ? 'Copia guardada.' : 'No se pudo guardar: concede permiso a la carpeta.'); setCopia(await estadoCopia()) }}>Copiar ahora</button>}
            {copia && <button className="btn text-peligro" onClick={async () => { await quitarCarpeta(); setCopia(null) }}>Desactivar</button>}</div></>}</section>
      <section className="space-y-2"><h2 className="text-xl">Uso sin conexión</h2>
        {fijo != null && <p className="text-sm text-suave">{fijo ? 'El navegador ha aceptado conservar tus datos aunque falte espacio.' : 'El navegador podría borrar los datos si falta espacio: instala la app o haz copias a menudo.'}</p>}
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
