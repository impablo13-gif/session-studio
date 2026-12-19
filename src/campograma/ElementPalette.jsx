import { MousePointer2, Square, Trash2 } from 'lucide-react'
import PaletteIcon from './icons/PaletteIcon.jsx'
import { MARKER_TYPES, ARROW_TYPES, COLOR_OPTIONS, COLORS } from './diagramModel.js'

export default function ElementPalette({ tool, setTool, activeColor, setActiveColor, onClearAll }) {
  return (
    <div className="palette card">
      <div className="section-title">Herramientas</div>
      <div className="section-hint">Elige un elemento y haz clic en el campo para colocarlo. La herramienta se queda activa para colocar varios seguidos.</div>

      <button type="button" className={`palette-tool${tool === 'select' ? ' is-active' : ''}`} onClick={() => setTool('select')}>
        <MousePointer2 size={18} />
        <span>Seleccionar / mover</span>
      </button>

      <div className="palette-group-label">Jugadores y material</div>
      <div className="palette-grid">
        {MARKER_TYPES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`palette-cell${tool === m.id ? ' is-active' : ''}`}
            onClick={() => setTool(m.id)}
            title={m.label}
          >
            <PaletteIcon type={m.id} color={m.hasLabel ? activeColor : m.defaultColor} />
            <span>{m.label}</span>
          </button>
        ))}
      </div>

      <div className="palette-group-label">Color activo (jugadores, texto, zonas)</div>
      <div className="color-swatches">
        {COLOR_OPTIONS.map((c) => (
          <button
            key={c}
            type="button"
            className={`color-swatch${activeColor === c ? ' is-active' : ''}`}
            style={{ background: COLORS[c] }}
            title={c}
            onClick={() => setActiveColor(c)}
          />
        ))}
      </div>

      <div className="palette-group-label">Flechas</div>
      <div className="palette-grid">
        {ARROW_TYPES.map((a) => (
          <button
            key={a.id}
            type="button"
            className={`palette-cell${tool === a.id ? ' is-active' : ''}`}
            onClick={() => setTool(a.id)}
            title={a.label}
          >
            <svg width={26} height={26} viewBox="0 0 26 26" aria-hidden="true">
              <line
                x1={3}
                y1={20}
                x2={21}
                y2={6}
                stroke={COLORS[a.defaultColor]}
                strokeWidth={2.4}
                strokeDasharray={a.dash || undefined}
                strokeLinecap="round"
              />
              <polygon points="21,6 15,8 19,12" fill={COLORS[a.defaultColor]} />
            </svg>
            <span>{a.label}</span>
          </button>
        ))}
      </div>

      <div className="palette-group-label">Zonas</div>
      <div className="palette-grid">
        <button type="button" className={`palette-cell${tool === 'zona' ? ' is-active' : ''}`} onClick={() => setTool('zona')} title="Zona / espacio de trabajo">
          <Square size={22} color={COLORS[activeColor]} fill={COLORS[activeColor]} fillOpacity={0.3} />
          <span>Zona</span>
        </button>
      </div>

      <div className="divider" />
      <button type="button" className="btn btn-danger btn-sm" onClick={onClearAll}>
        <Trash2 size={14} />
        Vaciar campograma
      </button>
    </div>
  )
}
