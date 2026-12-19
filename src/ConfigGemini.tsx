import { useState } from 'react'
import { borrarKey, formatoValido, getKey, getModelo, IAError, recordarClave, setRecordarClave, listarModelos, setKey, setModelo } from './ia/gemini'

export default function ConfigGemini() {
  const [key, setK] = useState(getKey()); const [ver, setVer] = useState(false)
  const [modelos, setModelos] = useState<string[]>(getModelo() ? [getModelo()] : []); const [modelo, setM] = useState(getModelo())
  const [estado, setEstado] = useState<'no' | 'ok' | 'error' | 'probando'>(getKey() && getModelo() ? 'ok' : 'no'); const [msg, setMsg] = useState('')
  const guardado = !!getKey()
  const [rec, setRec] = useState(recordarClave())
  const probar = async () => {
    if (!formatoValido(key)) { setEstado('error'); return setMsg('Formato no válido: las claves de Gemini empiezan por "AIza" y tienen unos 39 caracteres.') }
    setEstado('probando'); setMsg('')
    try {
      const ms = await listarModelos(key.trim()); setKey(key); setModelos(ms)
      const elegido = ms.includes(modelo) ? modelo : ms.find(m => /flash/.test(m) && !/lite|preview|exp/.test(m)) ?? ms[0]
      if (!elegido) throw new IAError('La clave funciona pero no hay modelos de texto disponibles.', 'respuesta')
      setM(elegido); setModelo(elegido); setEstado('ok'); setMsg(`Conectado. ${ms.length} modelos disponibles.`)
    } catch (e: any) { setEstado('error'); setMsg(e.message) }
  }
  const quitar = () => { if (confirm('¿Eliminar la clave guardada en este navegador?')) { borrarKey(); setK(''); setModelos([]); setM(''); setEstado('no'); setMsg('Clave eliminada.') } }
  const tag = { no: ['No configurada', 'text-suave'], ok: ['Conectada', 'text-ok'], error: ['Error', 'text-peligro'], probando: ['Probando…', 'text-aviso'] }[estado]
  return (
    <section className="space-y-3"><h2 className="font-semibold">Inteligencia artificial · Gemini API <span className={'ml-2 text-sm font-normal ' + tag[1]}>● {tag[0]}</span></h2>
      <label className="block text-sm">Clave de API
        <div className="mt-1 flex gap-2"><input className="input font-mono" type={ver ? 'text' : 'password'} autoComplete="off" spellCheck={false} placeholder="AIza…" value={key} onChange={e => setK(e.target.value)} />
          <button className="btn" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Mostrar'}</button></div></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rec} onChange={e => { setRec(e.target.checked); setRecordarClave(e.target.checked) }} />Recordar la clave en este equipo (si no, se olvida al cerrar la pestaña)</label>
      <div className="flex flex-wrap items-end gap-2">
        <button className="btn btn-p" onClick={probar} disabled={!key || estado === 'probando'}>Guardar y comprobar conexión</button>
        {modelos.length > 0 && <label className="text-sm">Modelo <select className="input !inline-block !w-auto" value={modelo} onChange={e => { setM(e.target.value); setModelo(e.target.value) }}>{modelos.map(m => <option key={m}>{m}</option>)}</select></label>}
        {guardado && <button className="btn text-peligro" onClick={quitar}>Eliminar clave</button>}
      </div>
      {msg && <p role="status" className={'text-sm ' + (estado === 'error' ? 'text-peligro' : 'text-suave')}>{msg}</p>}
      <p className="rounded-lg bg-papel p-3 text-xs text-suave">La clave se guarda solo en este navegador y se envía únicamente a Google. <b>No está cifrada ni protegida</b> frente a quien use este navegador o extensiones instaladas; no la uses en un ordenador compartido. Las cuotas gratuitas dependen del modelo y cambian: consulta las <a className="underline" href="https://ai.google.dev/gemini-api/docs/rate-limits" target="_blank" rel="noreferrer">condiciones oficiales</a>. Cada generación envía a Google el texto de tu petición y 3 tareas de ejemplo de tu biblioteca.</p>
    </section>)
}
