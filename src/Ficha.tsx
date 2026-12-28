import { useEffect, useRef, useState } from 'react'
import { marcarPendiente, puedoSalir } from './cambios'
import ImagenAmpliable from './ImagenAmpliable'
import ConMovimiento from './campograma/Reproductor'
import { limpiarTexto, CAMPOS_TEXTO } from './limpieza'
import { diasDesde, enlaceVideo, textoJugadores, usoPorTarea, temasDe, TEMAS_BASE } from './plan'
import { avisar } from './toast'
import { conHabituales } from './habituales'
import { hoyISO } from './fecha'
import { useFocusTrap } from './useFocusTrap'
import { anadirASesion, db, guardarTarea, marcarBorrada, nuevaTarea, uid, type Tarea } from './db'
import { bandaSeccion, nombreSeccion, SECCIONES } from './seccion'
import { useLiveQuery } from 'dexie-react-hooks'
import EditorCampograma from './campograma/Editor'
import Leyenda from './Leyenda'
import BotonesExportar from './BotonesExportar'
import { docDeTarea } from './exportar'
import { useEscape } from './useEscape'

const APARTADOS: { k: keyof Tarea; t: string; largo?: boolean }[] = [
  { k: 'fundamentacion', t: 'Fundamentación', largo: true }, { k: 'objetivos', t: 'Objetivos', largo: true }, { k: 'contenidos', t: 'Contenidos', largo: true }, { k: 'espacio', t: 'Espacio' }, { k: 'jugadores', t: 'Jugadores / organización' }, { k: 'material', t: 'Material' },
  { k: 'descripcion', t: 'Desarrollo', largo: true }, { k: 'reglas', t: 'Reglas', largo: true }, { k: 'consignas', t: 'Consignas', largo: true }, { k: 'comportamientos', t: 'Comportamientos esperados', largo: true },
  { k: 'correcciones', t: 'Correcciones / intervenciones del entrenador', largo: true }, { k: 'variables', t: 'Variables', largo: true }, { k: 'progresiones', t: 'Progresiones', largo: true },
  { k: 'regresiones', t: 'Regresiones', largo: true }, { k: 'indicadores', t: 'Indicadores de éxito', largo: true }, { k: 'observaciones', t: 'Observaciones', largo: true }, { k: 'video', t: 'Vídeo (enlace)' },
]
export default function Ficha({ id, onClose: cerrar, onOpen: abrir }: { id: string; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useLiveQuery(() => db.tareas.get(id), [id])
  const hist = useLiveQuery(() => db.historial.where('tareaId').equals(id).reverse().sortBy('ts'), [id])
  const rel = useLiveQuery(async () => t ? (await db.tareas.bulkGet(t.relaciones.map(r => r.id))).filter(Boolean) as Tarea[] : [], [t?.relaciones])
  const sesiones = useLiveQuery(() => db.sesiones.toArray(), []) ?? []
  const [ed, setEd] = useState<Tarea | null>(null), base = useRef<Tarea | null>(null) // base: la tarea al empezar a editar
  const cambios = ed && base.current ? Object.fromEntries((Object.keys(ed) as (keyof Tarea)[]).filter(k => ed[k] !== base.current![k]).map(k => [k, ed[k]])) as Partial<Tarea> : {}
  const sucio = Object.keys(cambios).length > 0
  useEffect(() => {
    marcarPendiente(sucio); if (!sucio) return
    const f = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', f)
    return () => { window.removeEventListener('beforeunload', f); marcarPendiente(false) }
  }, [sucio])
  const onClose = () => { if (puedoSalir()) cerrar() }
  const onOpen = (x: string) => { if (puedoSalir()) { setEd(null); abrir(x) } }
  const [tag, setTag] = useState(''), [tema, setTema] = useState(''), [col, setCol] = useState('')
  const [verHist, setVerHist] = useState(false)
  const [campo, setCampo] = useState(false)
  const aside = useRef<HTMLElement>(null)
  useFocusTrap(aside)
  useEscape(() => { if (!campo) onClose() })
  const colecciones = [...new Set((useLiveQuery(() => db.tareas.toArray(), []) ?? []).flatMap(x => x.colecciones ?? []))].sort()
  if (!t) return null
  const act = ed ?? t
  const editar = (n: Tarea) => { if (!ed) base.current = t; setEd(n) }
  const upd = (k: keyof Tarea, v: any) => editar({ ...act, [k]: v })
  const guardar = async () => { if (sucio) await guardarTarea({ ...t, ...cambios }, 'edición'); setEd(null) }
  const duplicar = async () => { const c = nuevaTarea({ ...t, id: uid(), nombre: t.nombre + ' (copia)', origen: 'manual', estado: 'manual', relaciones: [{ tipo: 'variante', id: t.id }], favorita: false, creada: Date.now() }); await db.tareas.add(c); onOpen(c.id) }
  const eliminar = async () => { const h = await db.historial.where('tareaId').equals(id).toArray(); await db.historial.where('tareaId').equals(id).delete(); await db.tareas.delete(id); await marcarBorrada(id); cerrar(); avisar(`Tarea «${t.nombre || 'sin nombre'}» eliminada`, async () => { await db.tareas.put(t); await db.historial.bulkPut(h); await marcarBorrada(id, false) }) }
  const uso = usoPorTarea(sesiones).get(id)
  const hoy = hoyISO()
  // Próximas primero (la más cercana arriba); después las pasadas recientes.
  const destinos = sesiones.filter(s => !s.plantilla).sort((a, b) => (+(a.fecha < hoy) - +(b.fecha < hoy)) || (a.fecha < hoy ? b.fecha.localeCompare(a.fecha) : a.fecha.localeCompare(b.fecha))).slice(0, 8)
  const aSesion = async (sid: string) => { const r = await anadirASesion(t, sid, conHabituales); avisar(r.mensaje, r.deshacer) }
  const limpiar = () => { const n = { ...act } as any; for (const k of CAMPOS_TEXTO) if (typeof n[k] === 'string') n[k] = limpiarTexto(n[k]); editar(n) }
  const faltan = APARTADOS.filter(({ k }) => !String(t[k] ?? '').trim()).length
  return (
    <aside ref={aside} className="fixed inset-y-0 right-0 z-30 flex w-full max-w-2xl flex-col border-l border-linea bg-hoja shadow-2xl no-print" role="dialog" aria-modal="true" aria-label="Ficha de tarea">
      <header className="flex items-start gap-3 border-b border-linea p-4">
        <div className="min-w-0 flex-1">
          {ed ? <input className="input text-lg font-semibold" value={act.nombre} onChange={e => upd('nombre', e.target.value)} placeholder="Nombre de la tarea" />
            : <h2 className="text-xl font-semibold leading-tight">{t.nombre || <span className="italic text-suave">Sin nombre {t.seccion && `· ${t.seccion.toLowerCase()}`}</span>}</h2>}
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
            {t.seccion && <span className="chip">{t.seccion}</span>}{t.duracionMin != null && <span className="chip">{t.duracionMin}'</span>}
            <span className="chip">{t.origen === 'importada' ? 'Importada' : t.origen === 'ia' ? 'Generada con IA' : 'Manual'}</span>
            <span className={'chip ' + (t.estado === 'extraida_completa' || t.estado === 'revisada' ? 'text-ok' : 'text-aviso')}>{t.estado.replace(/_/g, ' ')}</span>
          </div>
        </div>
        <button className="btn" onClick={onClose} aria-label="Cerrar">✕</button>
      </header>
      <div className="flex gap-2 overflow-x-auto border-b border-linea px-4 py-2 sm:flex-wrap [&>*]:shrink-0">
        {!ed && <select className="btn btn-p max-w-44" value="" aria-label="Añadir esta tarea a una sesión" onChange={e => e.target.value && aSesion(e.target.value)}>
          <option value="">+ Añadir a sesión</option><option value="nueva">Nueva sesión</option>
          {destinos.map(s => <option key={s.id} value={s.id}>{s.fecha.split('-').reverse().slice(0, 2).join('/')} · {s.nombre || 'Sin nombre'}</option>)}</select>}
        {ed ? <><button className="btn btn-p" onClick={guardar}>Guardar</button><button className="btn" onClick={limpiar}>Limpiar texto</button><button className="btn" onClick={() => setEd(null)}>Cancelar</button></>
          : <><button className="btn" onClick={() => editar(t)}>Editar</button>
            <button className="btn" onClick={limpiar} title="Une líneas cortadas y quita viñetas sueltas; lo revisas antes de guardar">Limpiar texto</button>
            <button className="btn" onClick={() => guardarTarea({ ...t, favorita: !t.favorita }, 'favorita')}>{t.favorita ? '★ Favorita' : '☆ Favorita'}</button>
            <button className="btn" onClick={duplicar}>Duplicar</button>
            <BotonesExportar doc={() => docDeTarea(t)} />
            <button className="btn" onClick={() => guardarTarea({ ...t, archivada: !t.archivada }, t.archivada ? 'recuperada' : 'archivada')}>{t.archivada ? 'Recuperar' : 'Archivar'}</button>
            {t.estado !== 'revisada' && <button className="btn" onClick={() => guardarTarea({ ...t, estado: 'revisada' }, 'marcada como revisada')}>Marcar revisada</button>}
            <button className="btn ml-auto text-peligro" onClick={eliminar}>Eliminar</button></>}
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <div className={'flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-lg font-bold uppercase tracking-wide ' + bandaSeccion(act.seccion)}>{nombreSeccion(act.seccion)}
          <select className="btn !text-tinta" aria-label="Parte de la sesión" value={act.seccion} onChange={e => { const v = e.target.value; ed ? upd('seccion', v) : guardarTarea({ ...t, seccion: v }, 'parte de la sesión') }}>{[...new Set([...SECCIONES, act.seccion])].map(x => <option key={x} value={x}>{x ? x.charAt(0) + x.slice(1).toLowerCase() : 'Sin asignar'}</option>)}</select></div>
        {t.grafico && <ConMovimiento key={id} campograma={t.campograma}><ImagenAmpliable src={t.grafico} alt="Esquema de la tarea" className="max-h-80 rounded-lg border border-linea" /></ConMovimiento>}
        {!ed && enlaceVideo(t.video) && <a className="btn w-fit" href={enlaceVideo(t.video)!} target="_blank" rel="noopener noreferrer">▶ Ver vídeo</a>}
        {t.grafico && t.campograma && <Leyenda />}
        {!t.grafico && <p className="rounded-lg border border-dashed border-linea p-3 text-sm text-suave">Sin esquema gráfico.</p>}
        {!ed && <button className="btn" onClick={() => setCampo(true)}>{t.grafico ? 'Editar / redibujar esquema' : 'Dibujar esquema'}</button>}
        {campo && <EditorCampograma inicial={t.campograma} referencia={t.campograma && !t.campograma.detectado ? t.graficoOriginal : t.graficoOriginal ?? t.grafico} onCerrar={() => setCampo(false)}
          onGuardar={async (d, png) => { await guardarTarea({ ...t, campograma: { ...d, detectado: undefined }, grafico: png, graficoOriginal: t.graficoOriginal ?? (t.campograma && !t.campograma.detectado ? null : t.grafico) }, 'esquema editado'); setCampo(false) }} />}
        {!ed && (() => {
          const puestos = temasDe(t)
          const poner = (temas: string[] | undefined) => guardarTarea({ ...t, temas }, 'contenidos')
          return <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-suave">Contenidos que trabaja <span className="font-normal normal-case">· {t.temas ? 'puestos por ti' : 'deducidos solos'}</span></h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {[...new Set([...TEMAS_BASE, ...puestos])].map(x => <button key={x} className={'chip ' + (puestos.includes(x) ? 'chip-on' : '')} aria-pressed={puestos.includes(x)} onClick={() => poner(puestos.includes(x) ? puestos.filter(y => y !== x) : [...puestos, x])}>{x}</button>)}
              <form onSubmit={async e => { e.preventDefault(); const v = tema.trim(); if (v && !puestos.includes(v)) await poner([...puestos, v]); setTema('') }}>
                <input className="rounded-full border border-linea px-2.5 py-0.5 text-xs outline-none" placeholder="+ otro contenido" aria-label="Añadir contenido" value={tema} onChange={e => setTema(e.target.value)} /></form>
              {t.temas && <button className="text-xs text-suave underline" onClick={() => poner(undefined)}>Volver a deducirlos</button>}
            </div>
          </section>
        })()}
        {!ed && (() => {
          const mias = t.colecciones ?? [], poner = (xs: string[]) => guardarTarea({ ...t, colecciones: xs }, 'colección')
          return <section><h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-suave">Mis colecciones</h3>
            <div className="flex flex-wrap items-center gap-1.5">{colecciones.map(x => <button key={x} className={'chip ' + (mias.includes(x) ? 'chip-on' : '')} aria-pressed={mias.includes(x)} onClick={() => poner(mias.includes(x) ? mias.filter(y => y !== x) : [...mias, x])}>{x}</button>)}
              <form onSubmit={async e => { e.preventDefault(); const v = col.trim(); if (v && !mias.includes(v)) await poner([...mias, v]); setCol('') }}>
                <input className="rounded-full border border-linea px-2.5 py-0.5 text-xs outline-none" placeholder="+ nueva colección" aria-label="Añadir a una colección nueva" value={col} onChange={e => setCol(e.target.value)} /></form></div></section>
        })()}
        <div className="flex flex-wrap items-center gap-1.5">
          {act.etiquetas.map(e => <span key={e} className="chip">{e}<button className="ml-1" onClick={() => guardarTarea({ ...t, etiquetas: t.etiquetas.filter(x => x !== e) }, 'etiqueta')} aria-label={'Quitar ' + e}>×</button></span>)}
          <form onSubmit={async e => { e.preventDefault(); const v = tag.trim(); if (v && !t.etiquetas.includes(v)) await guardarTarea({ ...t, etiquetas: [...t.etiquetas, v] }, 'etiqueta'); setTag('') }}>
            <input className="rounded-full border border-linea px-2.5 py-0.5 text-xs outline-none" placeholder="+ etiqueta" aria-label="Añadir etiqueta" value={tag} onChange={e => setTag(e.target.value)} /></form>
        </div>
        {APARTADOS.filter(({ k }) => ed || (String(t[k] ?? '').trim() && !(k === 'video' && enlaceVideo(t.video)))).map(({ k, t: titulo, largo }) => (
          <section key={k}>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-suave">{titulo}</h3>
            {ed ? (largo ? <textarea className="input min-h-24" value={String(act[k] ?? '')} onChange={e => upd(k, e.target.value)} /> : <input className="input" value={String(act[k] ?? '')} onChange={e => upd(k, e.target.value)} />)
              : <p className="whitespace-pre-wrap text-sm leading-relaxed">{String(t[k] ?? '').trim()}</p>}
          </section>))}
        {!ed && faltan > 0 && <button className="btn" onClick={() => editar(t)}>Completar ficha ({faltan} apartados vacíos)</button>}
        {ed ? <div className="flex flex-wrap gap-3 text-sm">{([['duracionMin', 'Duración (min)'], ['jugMin', 'Jugadores, mínimo'], ['jugMax', 'Jugadores, máximo']] as const).map(([k, l]) => <label key={k}>{l}<input type="number" min={0} className="input mt-1 !block !w-32" value={act[k] ?? ''} onChange={e => upd(k, e.target.value === '' ? null : Math.max(0, +e.target.value))} /></label>)}</div>
          : textoJugadores(t) && <p className="text-sm">Pide <b>{textoJugadores(t)}</b></p>}
        {!!rel?.length && <section><h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-suave">Relacionadas (duplicados y variantes)</h3>
          <ul className="space-y-1 text-sm">{t.relaciones.map(r => { const o = rel.find(x => x.id === r.id); return o && <li key={r.id}><button className="underline" onClick={() => onOpen(o.id)}>{o.nombre || '(sin nombre)'}</button> <span className="text-suave">· {r.tipo.replace('_', ' ')}{r.similitud ? ` ${Math.round(r.similitud * 100)}%` : ''} · {o.procedencia?.ruta.slice(0, 22)}</span></li> })}</ul></section>}
        <section className="rounded-lg bg-papel p-3 text-sm"><h3 className="mb-1 text-lg">Uso en sesiones</h3>
          {uso?.proxima && <p>Programada el {new Date(uso.proxima + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
          {uso?.veces ? <><p>Usada <b>{uso.veces}</b> {uso.veces === 1 ? 'vez' : 'veces'} · última el {new Date(uso.ultima + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ({diasDesde(uso.ultima) === 0 ? 'hoy' : `hace ${diasDesde(uso.ultima)} días`})</p>
            {uso.notas.length > 0 && <ul className="mt-1 space-y-1">{uso.notas.map((n, i) => <li key={i} className="rounded bg-hoja p-2 text-xs"><b>{n.fecha} · {n.sesion}:</b> {n.nota}</li>)}</ul>}</> : !uso?.proxima && <p className="text-suave">Todavía no se ha usado en ninguna sesión.</p>}</section>
        <section className="rounded-lg bg-papel p-3 text-xs text-suave">
          <h3 className="mb-1 font-semibold uppercase tracking-wide">Procedencia documental</h3>
          {t.procedencia ? <>Documento: {t.procedencia.ruta} · pág./diap. {t.procedencia.pagina}{t.procedencia.sesionNum ? ` · sesión ${t.procedencia.sesionNum}` : ''}{t.procedencia.fecha ? ` · ${t.procedencia.fecha}` : ''} · extraída {t.procedencia.extraida}
            {t.camposFaltantes.length > 0 && <div>No encontrado en el original: {t.camposFaltantes.join(', ')}</div>}</> : 'Creada en la aplicación.'}
          <div className="mt-1"><button className="underline" onClick={() => setVerHist(!verHist)}>Historial ({hist?.length ?? 0})</button></div>
          {verHist && <ul className="mt-1 space-y-0.5">{hist?.map(h => <li key={h.id}>{new Date(h.ts).toLocaleString('es-ES')} · {h.motivo} <button className="underline" onClick={async () => { if (confirm('¿Restaurar esa versión?')) await guardarTarea({ ...h.snapshot }, 'restaurada') }}>restaurar</button></li>)}</ul>}
        </section>
      </div>
    </aside>)
}
