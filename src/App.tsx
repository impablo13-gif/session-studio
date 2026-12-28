import { useEffect, useState } from 'react'
import { CalendarDays, Library, PencilRuler, Settings, Sparkles } from 'lucide-react'
import { db, importarBiblioteca, VERSION_BIBLIOTECA } from './db'
import Biblioteca from './Biblioteca'
import Ajustes from './Ajustes'
import Campograma from './Campograma'
import Sesiones from './Sesiones'
import Generadores, { type Pestana } from './Generadores'
import Avisos from './Avisos'
import { iniciarAutocopia } from './autocopia'
import { puedoSalir } from './cambios'

const NAV = [['sesiones', 'Sesiones', CalendarDays], ['tareas', 'Tareas', Library], ['campograma', 'Campograma', PencilRuler], ['generador', 'Generadores', Sparkles], ['ajustes', 'Ajustes', Settings]] as const
/** Pista de futsal esquemática: es la marca de la app. */
const Marca = () => <svg viewBox="0 0 40 30" className="h-6 w-8" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><rect x="2" y="2" width="36" height="26" rx="2" /><path d="M20 2v26" /><circle cx="20" cy="15" r="5" /><circle cx="20" cy="15" r="1.6" fill="#f5a700" stroke="none" /></svg>

export default function App() {
  const [vista, setVista] = useState<(typeof NAV)[number][0]>('sesiones')
  const [abrir, setAbrir] = useState<string | null>(null), [tema, setTema] = useState(''), [crearDesde, setCrearDesde] = useState<Pestana>('sesion')
  // Primera ejecución: carga la biblioteca extraída si la base está vacía.
  useEffect(() => { db.ajustes.get('biblioteca').then(v => { if (v?.valor !== VERSION_BIBLIOTECA) return importarBiblioteca() }).catch(console.error); iniciarAutocopia() }, [])
  const ir = (k: typeof vista) => { if (!puedoSalir()) return; if (k === 'sesiones') setAbrir(null); setTema(''); setCrearDesde('sesion'); setVista(k) }
  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="no-print hidden w-52 shrink-0 flex-col bg-pizarra text-white md:flex">
        <div className="flex items-center gap-2.5 px-5 pb-6 pt-5"><Marca /><b className="display text-xl font-semibold leading-none">Session<br />Studio</b></div>
        <nav className="flex flex-col gap-0.5 px-2" aria-label="Secciones">{NAV.map(([k, l, I]) =>
          <button key={k} onClick={() => ir(k)} aria-current={vista === k ? 'page' : undefined} className={'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ' + (vista === k ? 'bg-white/12 text-white' : 'text-white/65 hover:bg-white/8 hover:text-white')}><I size={18} aria-hidden className={vista === k ? 'text-balon' : ''} />{l}</button>)}</nav>
        <p className="mt-auto px-5 pb-4 text-xs text-white/40">Datos solo en este navegador</p>
      </aside>
      <main className="min-h-0 flex-1 overflow-hidden">{vista === 'sesiones' ? <Sesiones key={abrir ?? 'lista'} abrirId={abrir} onTema={t => { setTema(t); setVista('tareas') }} onFoto={() => { setCrearDesde('foto'); setVista('generador') }} onJson={() => { setCrearDesde('json'); setVista('generador') }} /> : vista === 'tareas' ? <Biblioteca key={tema} temaInicial={tema} /> : vista === 'campograma' ? <Campograma /> : vista === 'generador' ? <Generadores inicial={crearDesde} onAbrirSesion={id => { setAbrir(id); setVista('sesiones') }} /> : <Ajustes />}</main>
      <nav className="no-print flex shrink-0 border-t border-white/10 bg-pizarra pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Secciones">{NAV.map(([k, l, I]) =>
        <button key={k} onClick={() => ir(k)} aria-current={vista === k ? 'page' : undefined} className={'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ' + (vista === k ? 'text-balon' : 'text-white/65')}><I size={20} aria-hidden />{l}</button>)}</nav>
      <Avisos />
    </div>)
}
