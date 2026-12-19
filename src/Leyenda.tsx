import { ARROW_TYPES, COLORS, MARKER_TYPES } from './campograma/diagramModel.js'
/** Leyenda de símbolos de los esquemas (coherente con la paleta del editor). */
export default function Leyenda({ compacta = false }: { compacta?: boolean }) {
  return (
    <div className={'flex flex-wrap items-center gap-x-4 gap-y-1 text-suave ' + (compacta ? 'text-[9px]' : 'text-xs')} aria-label="Leyenda del esquema">
      <b className="text-tinta">Leyenda:</b>
      {(ARROW_TYPES as any[]).map(a => <span key={a.id} className="inline-flex items-center gap-1"><svg width="26" height="8"><path d={a.wavy ? 'M1 4 q3 -4 6 0 t6 0 t6 0 t6 0' : 'M1 4 H25'} fill="none" stroke={(COLORS as any)[a.defaultColor]} strokeWidth="2" strokeDasharray={a.dash ?? undefined} /></svg>{a.label.replace(/ \(.*\)/, '').toLowerCase()}</span>)}
      {(MARKER_TYPES as any[]).filter(m => ['jugador', 'portero', 'balon', 'cono', 'porteria'].includes(m.id)).map(m => <span key={m.id}>● {m.label.toLowerCase()}</span>)}
      <span>Rojo/azul = equipos; negro = portero</span>
    </div>)
}
