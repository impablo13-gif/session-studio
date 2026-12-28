import { RotateCw, RotateCcw, Trash2 } from 'lucide-react'
import { mirarAlBalon, SWATCHES, COLORS, markerMeta, arrowMeta, ARROW_TYPES } from './diagramModel.js'

export default function Inspector({ diagram, onChange, selection, onSelectionChange }) {
  if (!selection) {
    return (
      <div className="card inspector">
        <div className="section-title">Propiedades</div>
        <div className="section-hint">Selecciona un elemento del campograma para editarlo, o usa las herramientas de la izquierda para añadir uno nuevo.</div>
      </div>
    )
  }

  if (selection.kind === 'element') {
    const el = diagram.elements.find((e) => e.id === selection.id)
    if (!el) return null
    const meta = markerMeta(el.type)
    function patch(p) {
      onChange({ elements: diagram.elements.map((e) => (e.id === el.id ? { ...e, ...p } : e)) })
    }
    function remove() {
      onChange({ elements: diagram.elements.filter((e) => e.id !== el.id) })
      onSelectionChange(null)
    }
    return (
      <div className="card inspector">
        <div className="section-title">{meta.label}</div>
        <div className="color-swatches">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch${el.color === c ? ' is-active' : ''}`}
              style={{ background: COLORS[c] }}
              onClick={() => patch({ color: c })}
            />
          ))}
        </div>
        {meta.hasLabel && (
          <div className="field">
            <label className="field__label">{el.type === 'texto' ? 'Texto' : 'Número / inicial'}</label>
            <input type="text" value={el.label} maxLength={el.type === 'texto' ? 24 : 3} onChange={(e) => patch({ label: e.target.value })} />
          </div>
        )}
        {el.type !== 'balon' && el.type !== 'fitball' && el.type !== 'escalera' && el.type !== 'texto' && (
          <div className="field">
            <label className="field__label">{el.type === 'jugador' || el.type === 'portero' ? 'Orientación corporal' : 'Rotación'}</label>
            <div className="row">
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => patch({ rotation: (el.rotation || 0) - 15 })}>
                <RotateCcw size={14} />
              </button>
              <button type="button" className="btn btn-secondary btn-sm btn-icon" onClick={() => patch({ rotation: (el.rotation || 0) + 15 })}>
                <RotateCw size={14} />
              </button>
            </div>
          </div>
        )}
        {(el.type === 'jugador' || el.type === 'portero') && diagram.elements.some((e) => e.type === 'balon') && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange({ elements: mirarAlBalon(diagram, (e) => e.id === el.id) })}>Mirar al balón</button>
        )}
        {el.type === 'balon' && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onChange({ elements: mirarAlBalon(diagram) })}>Que todos miren al balón</button>
        )}
        <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
          <Trash2 size={14} />
          Eliminar
        </button>
      </div>
    )
  }

  if (selection.kind === 'zone') {
    const z = diagram.zones.find((zz) => zz.id === selection.id)
    if (!z) return null
    function patch(p) {
      onChange({ zones: diagram.zones.map((zz) => (zz.id === z.id ? { ...zz, ...p } : zz)) })
    }
    function remove() {
      onChange({ zones: diagram.zones.filter((zz) => zz.id !== z.id) })
      onSelectionChange(null)
    }
    return (
      <div className="card inspector">
        <div className="section-title">Zona</div>
        <div className="color-swatches">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch${z.color === c ? ' is-active' : ''}`}
              style={{ background: COLORS[c] }}
              onClick={() => patch({ color: c })}
            />
          ))}
        </div>
        <div className="field">
          <label className="field__label">Etiqueta</label>
          <input type="text" value={z.label} onChange={(e) => patch({ label: e.target.value })} placeholder="p.ej. Espacio de juego 12x12" />
        </div>
        <div className="field">
          <label className="field__label">Opacidad</label>
          <input type="range" min={0.08} max={0.6} step={0.02} value={z.opacity} onChange={(e) => patch({ opacity: Number(e.target.value) })} />
        </div>
        <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
          <Trash2 size={14} />
          Eliminar
        </button>
      </div>
    )
  }

  if (selection.kind === 'arrow') {
    const a = diagram.arrows.find((aa) => aa.id === selection.id)
    if (!a) return null
    const meta = arrowMeta(a.kind)
    function patch(p) {
      onChange({ arrows: diagram.arrows.map((aa) => (aa.id === a.id ? { ...aa, ...p } : aa)) })
    }
    function remove() {
      onChange({ arrows: diagram.arrows.filter((aa) => aa.id !== a.id) })
      onSelectionChange(null)
    }
    return (
      <div className="card inspector">
        <div className="section-title">Flecha</div>
        <div className="field">
          <label className="field__label">Tipo</label>
          <select value={a.kind} onChange={(e) => patch({ kind: e.target.value, color: arrowMeta(e.target.value).defaultColor })}>
            {ARROW_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="color-swatches">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch${a.color === c ? ' is-active' : ''}`}
              style={{ background: COLORS[c] }}
              onClick={() => patch({ color: c })}
            />
          ))}
        </div>
        <div className="section-hint">Arrastra los puntos blancos sobre la flecha para ajustar su trazado.</div>
        <button type="button" className="btn btn-danger btn-sm" onClick={remove}>
          <Trash2 size={14} />
          Eliminar
        </button>
      </div>
    )
  }

  return null
}
