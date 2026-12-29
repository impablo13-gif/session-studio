import { useEffect, useState } from 'react'
import { conHabituales } from './habituales'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type SesionTarea } from './db'
import { comprobar, elegir, generarSesion, tareaDeDecision, type Hueco, type ParamsSesion, type Resultado } from './ia/sesion'
import { getKey, getModelo } from './ia/gemini'
import { generarEsquema } from './ia/generar'
import { rasterizarDiagrama } from './campograma/raster'
import PistaVacia from './PistaVacia'

const CAMPOS: [keyof ParamsSesion, string, string][] = [['equipo', 'Equipo', 'Juvenil DH'], ['categoria', 'Categoría', ''], ['jugadores', 'Jugadores disponibles', '14'], ['duracion', 'Duración total (min)', '90'], ['dia', 'Día de entrenamiento', 'MD-2'], ['exigencia', 'Nivel de exigencia', 'media-alta'], ['contexto', 'Contexto competitivo', 'partido el sábado contra un rival que presiona alto'], ['limitaciones', 'Limitaciones', 'sin porteros / 2 lesionados'], ['material', 'Material disponible', 'conos, petos, 2 minipalizadas']]
const TIPO: Record<SesionTarea['tipo'], string> = { biblioteca: 'de tu biblioteca', adaptada: 'adaptada', generada: 'generada desde cero' }

export default function GeneradorSesion({ onAbrir }: { onAbrir: (id: string) => void }) {
  const todas = useLiveQuery(() => db.tareas.toArray(), []) ?? []
  const previas = useLiveQuery(() => db.sesiones.orderBy('modificada').reverse().limit(3).toArray(), []) ?? []
  const ultima = previas[0]
  const [aviso, setAviso] = useState('')
  const [p, setP] = useState<ParamsSesion>({ texto: '' }); const [r, setR] = useState<Resultado | null>(null)
  const [mapa, setMapa] = useState<Record<string, Hueco>>({}); const [cargando, setCargando] = useState(''); const [error, setError] = useState(''); const [ver, setVer] = useState<string | null>(null)
  const listo = !!getKey() && !!getModelo()
  useEffect(() => { if (ultima && !p.equipo && !p.categoria) setP(x => ({ ...x, equipo: ultima.equipo, categoria: ultima.categoria, temporada: ultima.temporada })) }, [ultima]) // reutiliza datos ya registrados

  const ejecutar = async (etiqueta: string, fn: () => Promise<void>) => { setCargando(etiqueta); setError(''); try { await fn() } catch (e: any) { setError(e.message) } finally { setCargando('') } }
  const generar = () => ejecutar('Planificando la sesión y buscando en tu biblioteca…', async () => {
    const res = await generarSesion(p, todas, previas); const m: Record<string, Hueco> = {}
    res.huecos.forEach(x => { const t = res.sesion.bloques[x.bi]?.tareas[x.hi]; if (t) m[t.uid] = x.h }); setMapa(m); setR(res); setVer(null)
  })
  const idsUsados = (s: Resultado, salvo: string[]) => new Set(s.sesion.bloques.flatMap(b => b.tareas).filter(t => !salvo.includes(t.uid) && t.tareaId).map(t => t.tareaId!))
  const sustituir = (bi: number, uids: string[]) => r && ejecutar(uids.length > 1 ? 'Regenerando el bloque…' : 'Buscando otra tarea…', async () => {
    const items = uids.map((u, i) => ({ idx: i, h: mapa[u] ?? { rol: 'sustituir', consulta: r.sesion.bloques[bi].nombre, seccion: '', duracion: r.sesion.bloques[bi].tareas.find(t => t.uid === u)?.duracionMin ?? 10 } }))
    const { decs, cands } = await elegir(p, r.plan, items, todas, idsUsados(r, uids))
    const s = structuredClone(r.sesion); const nm = { ...mapa }
    uids.forEach((u, i) => { const ti = s.bloques[bi].tareas.findIndex(t => t.uid === u); const nt = tareaDeDecision(decs.find(d => +d.hueco === i)!, cands.get(i)!); s.bloques[bi].tareas[ti] = nt; nm[nt.uid] = items[i].h; delete nm[u] })
    setMapa(nm); setR({ ...r, sesion: s, avisos: comprobar(s, p) })
  })
  const mutar = (bi: number, u: string, fn: (t: SesionTarea) => void) => { if (!r) return; const s = structuredClone(r.sesion); const t = s.bloques[bi].tareas.find(x => x.uid === u); if (t) fn(t); setR({ ...r, sesion: s }) }
  const aBiblioteca = async (bi: number, t: SesionTarea) => { await db.tareas.add({ ...t.snapshot, modificada: Date.now() }); mutar(bi, t.uid, x => { x.tareaId = x.snapshot.id }); setAviso(`«${t.snapshot.nombre}» guardada en la biblioteca como pendiente de revisión.`) }
  const dibujar = (bi: number, t: SesionTarea) => ejecutar('Dibujando el esquema…', async () => {
    const d = await generarEsquema(t.snapshot); const png = await rasterizarDiagrama(d)
    if (t.tareaId) await db.tareas.update(t.tareaId, { campograma: d, grafico: png, modificada: Date.now() })
    mutar(bi, t.uid, x => { x.snapshot.campograma = d; x.snapshot.grafico = png })
  })
  const quitar = (bi: number, u: string) => { if (!r) return; const s = structuredClone(r.sesion); s.bloques[bi].tareas = s.bloques[bi].tareas.filter(t => t.uid !== u); setR({ ...r, sesion: s, avisos: comprobar(s, p) }) }
  const guardar = async () => { if (!r) return; await db.sesiones.add({ ...conHabituales(r.sesion), modificada: Date.now() }); onAbrir(r.sesion.id) }
  const tot = r?.sesion.bloques.reduce((a, b) => a + b.tareas.reduce((x, t) => x + (t.duracionMin ?? 0), 0), 0) ?? 0

  return (
    <div className="grid h-full gap-4 overflow-y-auto p-4 lg:grid-cols-[22rem_1fr]">
      <div className="space-y-3">
        <h1 className="text-xl font-semibold">Generador de sesiones</h1>
        {!listo && <p className="rounded-lg border border-aviso/40 bg-papel p-3 text-sm">Falta configurar Gemini (clave y modelo) en <b>Ajustes</b>.</p>}
        <label className="block text-sm">¿Qué quieres trabajar?<textarea className="input mt-1" rows={4} placeholder="Ej.: salida de presión y finalización tras superioridad, sesión de martes antes de jugar contra un rival que presiona alto" value={p.texto} onChange={e => setP({ ...p, texto: e.target.value })} /></label>
        <details className="rounded-lg border border-linea bg-hoja p-3"><summary className="cursor-pointer text-sm font-medium">Contexto y limitaciones (opcional)</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">{CAMPOS.map(([k, l, ph]) => <label key={k} className={'text-xs text-suave ' + (['contexto', 'limitaciones', 'material'].includes(k) ? 'col-span-2' : '')}>{l}<input className="input mt-0.5" placeholder={ph} value={p[k] ?? ''} onChange={e => setP({ ...p, [k]: e.target.value })} /></label>)}</div></details>
        <button className="btn btn-p w-full" disabled={!listo || !!cargando || !p.texto.trim()} onClick={generar}>{r ? 'Generar otra sesión' : 'Generar sesión'}</button>
        <p className="text-xs text-suave">Primero se busca en tu biblioteca ({todas.filter(t => !t.archivada && t.estado !== 'duplicada').length} tareas). La IA solo planifica, elige, adapta y, si nada encaja, crea una tarea nueva, siempre señalada. No hay puntuaciones: las comprobaciones son avisos.</p>
      </div>
      <div className="min-w-0 space-y-3">
        {aviso && <p role="status" className="rounded-lg bg-papel p-3 text-sm text-ok">{aviso}</p>}
        {cargando && <p role="status" className="rounded-lg bg-papel p-3 text-sm">{cargando}</p>}
        {error && <p role="alert" className="rounded-lg border border-acento/40 bg-papel p-3 text-sm text-peligro">{error}</p>}
        {!r && !cargando && !error && <p className="rounded-2xl border border-dashed border-linea p-10 text-center text-sm text-suave">La sesión propuesta aparecerá aquí, con la justificación de cada tarea.</p>}
        {r && <article className="space-y-4 rounded-2xl border border-linea bg-hoja p-4">
          <header><h2 className="text-lg font-semibold">{r.sesion.objetivoPrincipal}</h2><p className="mt-1 text-sm text-suave">{r.plan.contenidos?.join(' · ')}</p>
            <p className="mt-2 text-sm"><b>Progresión:</b> {r.sesion.justificacion}</p>{r.sesion.observaciones && <p className="mt-1 text-sm text-suave">{r.sesion.observaciones}</p>}
            <p className="mt-2 text-sm"><b>{tot} min</b>{p.duracion && <span className="text-suave"> de {p.duracion}</span>}</p></header>
          {r.avisos.length > 0 && <ul className="rounded-lg bg-papel p-3 text-xs text-aviso">{r.avisos.map((a, i) => <li key={i}>⚠ {a}</li>)}</ul>}
          {r.sesion.bloques.map((b, bi) => <section key={b.uid} className="rounded-xl border border-linea">
            <header className="flex flex-wrap items-center gap-2 border-b border-linea bg-papel/60 px-3 py-2"><b className="uppercase tracking-wide">{b.nombre}</b><span className="text-sm text-suave">{b.objetivo}</span>
              <button className="btn ml-auto px-2 py-1 text-xs" disabled={!!cargando || !b.tareas.length} onClick={() => sustituir(bi, b.tareas.map(t => t.uid))}>Regenerar bloque</button></header>
            <ul className="divide-y divide-linea">{b.tareas.map(t => <li key={t.uid} className="space-y-1 p-3">
              <div className="flex items-start gap-3">{t.snapshot.grafico ? <img src={t.snapshot.grafico} alt="" className="h-14 w-16 rounded bg-papel object-contain" /> : <PistaVacia inicial={t.snapshot.campograma} onGuardar={(d, png) => mutar(bi, t.uid, x => { x.snapshot.campograma = d; x.snapshot.grafico = png })} className="h-14 w-16 rounded bg-papel object-contain" />}
                <div className="min-w-0 flex-1"><div className="text-sm font-semibold">{t.snapshot.nombre || '(sin nombre)'} <span className="chip ml-1">{TIPO[t.tipo]}</span> <span className="chip">{t.duracionMin ?? '?'}'</span></div>
                  <p className="text-xs text-suave">{t.justificacion}</p>{t.adaptacion && <p className="mt-1 rounded bg-papel p-1.5 text-xs"><b>Adaptación:</b> {t.adaptacion}</p>}</div>
                <div className="flex shrink-0 flex-col gap-1"><button className="btn px-2 py-1 text-xs" disabled={!!cargando} onClick={() => sustituir(bi, [t.uid])}>Sustituir</button><button className="btn px-2 py-1 text-xs" onClick={() => setVer(ver === t.uid ? null : t.uid)}>{ver === t.uid ? 'Ocultar' : 'Ver'}</button><button className="btn px-2 py-1 text-xs text-peligro" onClick={() => quitar(bi, t.uid)}>Quitar</button></div></div>
              {t.tipo === 'generada' && <div className="flex flex-wrap gap-2"><button className="btn px-2 py-1 text-xs" disabled={!!cargando || !!t.tareaId} onClick={() => aBiblioteca(bi, t)}>{t.tareaId ? 'Ya está en la biblioteca' : 'Guardar en la biblioteca'}</button><button className="btn px-2 py-1 text-xs" disabled={!!cargando} onClick={() => dibujar(bi, t)}>{t.snapshot.campograma ? 'Redibujar esquema con IA' : 'Dibujar esquema con IA'}</button></div>}
              {ver === t.uid && <p className="whitespace-pre-wrap rounded bg-papel p-2 text-xs">{t.snapshot.descripcion || 'Sin descripción'}</p>}</li>)}
              {!b.tareas.length && <li className="p-3 text-xs text-suave">Bloque vacío.</li>}</ul></section>)}
          <div className="flex flex-wrap gap-2 border-t border-linea pt-3"><button className="btn btn-p" onClick={guardar}>Guardar y abrir en el editor</button><button className="btn text-peligro" onClick={() => { if (confirm('¿Descartar esta propuesta?')) setR(null) }}>Descartar</button></div>
        </article>}
      </div>
    </div>)
}
