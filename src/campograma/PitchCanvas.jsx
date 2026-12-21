import { useMemo, useRef, useState, useEffect, useCallback } from 'react'
import { CourtMarkings } from './FutsalCourt.jsx'
import MarkerGlyph from './icons/MarkerGlyph.jsx'
import { getCourtGeometry } from './courtGeometry.js'
import {
  MARKER_TYPE_IDS,
  ARROW_TYPES,
  COLORS,
  createElement,
  createArrow,
  createZone,
  arrowMeta,
} from './diagramModel.js'

const ARROW_IDS = ARROW_TYPES.map((a) => a.id)

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

function parseViewBox(vb) {
  const [x, y, w, h] = vb.split(' ').map(Number)
  return { x, y, w, h }
}

function pathFromPoints(points, wavy) {
  if (points.length < 2) return ''
  if (!wavy) return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  // línea ondulada: zigzag perpendicular al segmento entre cada par de puntos
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len
    const ny = dx / len
    const segments = Math.max(2, Math.round(len / 3.2))
    const amp = 1.6
    for (let s = 1; s <= segments; s++) {
      const t = s / segments
      const px = a.x + dx * t + nx * amp * (s % 2 === 0 ? -1 : 1)
      const py = a.y + dy * t + ny * amp * (s % 2 === 0 ? -1 : 1)
      d += ` L ${px} ${py}`
    }
  }
  return d
}

function arrowHeadPoints(from, to, size) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const angle = Math.atan2(dy, dx)
  const a1 = angle + Math.PI * 0.82
  const a2 = angle - Math.PI * 0.82
  return `${to.x},${to.y} ${to.x + size * Math.cos(a1)},${to.y + size * Math.sin(a1)} ${to.x + size * Math.cos(a2)},${to.y + size * Math.sin(a2)}`
}

export default function PitchCanvas({ diagram, onChange, tool, setTool, activeColor, selection, onSelectionChange }) {
  const svgRef = useRef(null)
  const [draft, setDraft] = useState(null) // { kind, color, points: [{x,y}] } en % del recorte
  const [cursorPct, setCursorPct] = useState(null)
  const dragRef = useRef(null)

  const geometry = useMemo(() => getCourtGeometry(diagram.orientation, diagram.half), [diagram.orientation, diagram.half])
  const vb = useMemo(() => parseViewBox(geometry.viewBox), [geometry.viewBox])

  const toPercent = useCallback((clientX, clientY) => {
    const rect = svgRef.current.getBoundingClientRect()
    return {
      x: clamp(((clientX - rect.left) / rect.width) * 100, 0, 100),
      y: clamp(((clientY - rect.top) / rect.height) * 100, 0, 100),
    }
  }, [])

  const toViewBoxPx = useCallback(
    (pct) => ({ x: vb.x + (pct.x / 100) * vb.w, y: vb.y + (pct.y / 100) * vb.h }),
    [vb]
  )

  const isMarkerTool = MARKER_TYPE_IDS.includes(tool)
  const isArrowTool = ARROW_IDS.includes(tool)
  const isZoneTool = tool === 'zona'

  function nextLabelFor(type, color) {
    if (type !== 'jugador' && type !== 'portero') return ''
    const n = diagram.elements.filter((e) => e.type === type && e.color === color).length + 1
    return String(n)
  }

  function finishDraftArrow(points) {
    if (points.length >= 2) {
      const arrow = createArrow(draft.kind, points)
      arrow.color = draft.color
      onChange({ arrows: [...diagram.arrows, arrow] })
      onSelectionChange({ kind: 'arrow', id: arrow.id })
    }
    setDraft(null)
  }

  function handleBackgroundPointerDown(e) {
    // Los hijos interactivos (elementos/zonas/flechas) llaman a stopPropagation,
    // así que si el evento llega aquí es siempre un clic sobre el campo (sea la
    // línea, el suelo o el rectángulo invisible de fondo).
    const pct = toPercent(e.clientX, e.clientY)

    if (isMarkerTool) {
      const el = createElement(tool, pct.x, pct.y)
      el.color = activeColor
      el.label = nextLabelFor(tool, activeColor)
      onChange({ elements: [...diagram.elements, el] })
      onSelectionChange({ kind: 'element', id: el.id })
      return
    }

    if (isArrowTool) {
      if (!draft || draft.kind !== tool) {
        setDraft({ kind: tool, color: arrowMeta(tool).defaultColor, points: [pct] })
      } else {
        setDraft({ ...draft, points: [...draft.points, pct] })
      }
      return
    }

    if (isZoneTool) {
      if (!draft || draft.kind !== 'zona') {
        setDraft({ kind: 'zona', start: pct })
      } else {
        const { start } = draft
        const x = Math.min(start.x, pct.x)
        const y = Math.min(start.y, pct.y)
        const w = Math.max(3, Math.abs(pct.x - start.x))
        const h = Math.max(3, Math.abs(pct.y - start.y))
        const zone = createZone(x, y, w, h)
        zone.color = activeColor
        onChange({ zones: [...diagram.zones, zone] })
        onSelectionChange({ kind: 'zone', id: zone.id })
        setDraft(null)
      }
      return
    }

    // herramienta "seleccionar": clic en vacío deselecciona
    onSelectionChange(null)
  }

  function handleBackgroundPointerMove(e) {
    if (draft && (isArrowTool || isZoneTool)) {
      setCursorPct(toPercent(e.clientX, e.clientY))
    }
  }

  function handleBackgroundDoubleClick() {
    if (draft && isArrowTool) finishDraftArrow(draft.points)
  }

  useEffect(() => {
    function onKeyDown(e) {
      const tag = document.activeElement?.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA'
      if (e.key === 'Escape') {
        if (draft) setDraft(null)
        else onSelectionChange(null)
      }
      if (!typing && (e.key === 'Delete' || e.key === 'Backspace') && selection) {
        e.preventDefault()
        removeSelection()
      }
      if (!typing && e.key === 'Enter' && draft && isArrowTool) {
        finishDraftArrow(draft.points)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })

  function removeSelection() {
    if (!selection) return
    if (selection.kind === 'element') onChange({ elements: diagram.elements.filter((e) => e.id !== selection.id) })
    if (selection.kind === 'arrow') onChange({ arrows: diagram.arrows.filter((a) => a.id !== selection.id) })
    if (selection.kind === 'zone') onChange({ zones: diagram.zones.filter((z) => z.id !== selection.id) })
    onSelectionChange(null)
  }

  // ---------- arrastre de elementos existentes ----------

  function startDrag(kind, id, extra) {
    return (e) => {
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      dragRef.current = { kind, id, extra }
      onSelectionChange({ kind, id })
      setTool('select')
    }
  }

  function onDragMove(e) {
    const drag = dragRef.current
    if (!drag) return
    const pct = toPercent(e.clientX, e.clientY)
    if (drag.kind === 'element') {
      onChange({
        elements: diagram.elements.map((el) => (el.id === drag.id ? { ...el, x: clamp(pct.x, 0, 100), y: clamp(pct.y, 0, 100) } : el)),
      })
    } else if (drag.kind === 'zone-move') {
      const z = diagram.zones.find((zz) => zz.id === drag.id)
      if (!z) return
      const nx = clamp(pct.x - drag.extra.offX, 0, 100 - z.w)
      const ny = clamp(pct.y - drag.extra.offY, 0, 100 - z.h)
      onChange({ zones: diagram.zones.map((zz) => (zz.id === drag.id ? { ...zz, x: nx, y: ny } : zz)) })
    } else if (drag.kind === 'zone-resize') {
      onChange({
        zones: diagram.zones.map((zz) =>
          zz.id === drag.id ? { ...zz, w: clamp(pct.x - zz.x, 3, 100 - zz.x), h: clamp(pct.y - zz.y, 3, 100 - zz.y) } : zz
        ),
      })
    } else if (drag.kind === 'arrow-point') {
      onChange({
        arrows: diagram.arrows.map((a) =>
          a.id === drag.id ? { ...a, points: a.points.map((p, i) => (i === drag.extra.index ? pct : p)) } : a
        ),
      })
    }
  }

  function onDragEnd() {
    dragRef.current = null
  }

  const draftPoints = draft?.kind === 'zona' ? null : draft?.points
  const previewPolyline = draft && isArrowTool && cursorPct ? [...draft.points, cursorPct] : draftPoints

  return (
    <div className="pitch-canvas-wrap">
      {draft && (isArrowTool || isZoneTool) && (
        <div className="pitch-draft-bar no-print">
          <span>
            {isArrowTool
              ? `Dibujando flecha (${draft.points.length} punto${draft.points.length === 1 ? '' : 's'}) — doble clic o Enter para terminar`
              : 'Haz clic en la esquina opuesta de la zona para cerrarla'}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>
            Cancelar
          </button>
        </div>
      )}
      <svg
        ref={svgRef}
        viewBox={geometry.viewBox}
        style={{ aspectRatio: geometry.aspect, width: '100%', height: 'auto', display: 'block', touchAction: 'none' }}
        preserveAspectRatio="none"
        className={`pitch-svg tool-${tool}`}
        onPointerDown={handleBackgroundPointerDown}
        onPointerMove={(e) => {
          handleBackgroundPointerMove(e)
          onDragMove(e)
        }}
        onPointerUp={onDragEnd}
        onDoubleClick={handleBackgroundDoubleClick}
      >
        <rect data-bg="1" x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="transparent" />
        <CourtMarkings orientation={diagram.orientation} fondo={diagram.fondo} />

        {/* zonas */}
        {diagram.zones.map((z) => {
          const p1 = toViewBoxPx({ x: z.x, y: z.y })
          const p2 = toViewBoxPx({ x: z.x + z.w, y: z.y + z.h })
          const selected = selection?.kind === 'zone' && selection.id === z.id
          return (
            <g key={z.id}>
              <rect
                x={p1.x}
                y={p1.y}
                width={p2.x - p1.x}
                height={p2.y - p1.y}
                fill={COLORS[z.color] || COLORS.rojo}
                fillOpacity={z.opacity}
                stroke={selected ? '#6e1b32' : COLORS[z.color] || COLORS.rojo}
                strokeWidth={selected ? 1.6 : 1}
                strokeDasharray={selected ? '4 2' : undefined}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  e.currentTarget.setPointerCapture(e.pointerId)
                  const pct = toPercent(e.clientX, e.clientY)
                  dragRef.current = { kind: 'zone-move', id: z.id, extra: { offX: pct.x - z.x, offY: pct.y - z.y } }
                  onSelectionChange({ kind: 'zone', id: z.id })
                  setTool('select')
                }}
                style={{ cursor: 'move' }}
              />
              {z.label && (
                <text x={(p1.x + p2.x) / 2} y={p1.y - 3} textAnchor="middle" fontSize={7} fontWeight={700} fill="#1c1418" fontFamily="Inter, sans-serif">
                  {z.label}
                </text>
              )}
              {selected && (
                <rect
                  x={p2.x - 3}
                  y={p2.y - 3}
                  width={6}
                  height={6}
                  fill="#6e1b32"
                  style={{ cursor: 'nwse-resize' }}
                  onPointerDown={startDrag('zone-resize', z.id)}
                />
              )}
            </g>
          )
        })}

        {/* flechas */}
        {diagram.arrows.map((a) => {
          const meta = arrowMeta(a.kind)
          const pts = a.points.map(toViewBoxPx)
          const selected = selection?.kind === 'arrow' && selection.id === a.id
          const color = COLORS[a.color] || COLORS[meta.defaultColor]
          const last = pts[pts.length - 1]
          const prev = pts[pts.length - 2] || pts[0]
          return (
            <g
              key={a.id}
              onPointerDown={(e) => {
                e.stopPropagation()
                onSelectionChange({ kind: 'arrow', id: a.id })
                setTool('select')
              }}
              style={{ cursor: 'pointer' }}
            >
              <path
                d={pathFromPointsVB(pts, meta.wavy)}
                fill="none"
                stroke={color}
                strokeWidth={selected ? meta.width + 1 : meta.width}
                strokeDasharray={meta.dash || undefined}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <polygon points={arrowHeadPoints(prev, last, meta.width * 2.6)} fill={color} />
              {selected &&
                pts.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={2.4}
                    fill="#fff"
                    stroke="#6e1b32"
                    strokeWidth={1.2}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      e.currentTarget.setPointerCapture(e.pointerId)
                      dragRef.current = { kind: 'arrow-point', id: a.id, extra: { index: i } }
                      onSelectionChange({ kind: 'arrow', id: a.id })
                    }}
                  />
                ))}
            </g>
          )
        })}

        {/* trazo en curso */}
        {previewPolyline && previewPolyline.length > 0 && (
          <path
            d={pathFromPointsVB(previewPolyline.map(toViewBoxPx), draft && arrowMeta(draft.kind).wavy)}
            fill="none"
            stroke="#6e1b32"
            strokeWidth={2}
            strokeDasharray="3 2"
          />
        )}
        {draft?.kind === 'zona' && cursorPct && (
          <rect
            x={toViewBoxPx({ x: Math.min(draft.start.x, cursorPct.x), y: Math.min(draft.start.y, cursorPct.y) }).x}
            y={toViewBoxPx({ x: Math.min(draft.start.x, cursorPct.x), y: Math.min(draft.start.y, cursorPct.y) }).y}
            width={Math.abs(toViewBoxPx(cursorPct).x - toViewBoxPx(draft.start).x)}
            height={Math.abs(toViewBoxPx(cursorPct).y - toViewBoxPx(draft.start).y)}
            fill={COLORS[activeColor]}
            fillOpacity={0.22}
            stroke={COLORS[activeColor]}
            strokeDasharray="3 2"
          />
        )}

        {/* elementos (jugadores, material) */}
        {diagram.elements.map((el) => {
          const p = toViewBoxPx(el)
          const selected = selection?.kind === 'element' && selection.id === el.id
          return (
            <g
              key={el.id}
              transform={`translate(${p.x} ${p.y}) rotate(${el.rotation || 0})`}
              style={{ cursor: 'grab' }}
              onPointerDown={startDrag('element', el.id)}
            >
              {selected &&
                (el.type === 'jugador' || el.type === 'portero' ? (
                  <circle cx={1} cy={3} r={17} fill="none" stroke="#6e1b32" strokeWidth={1.2} strokeDasharray="2.4 2" />
                ) : (
                  <circle r={11} fill="none" stroke="#6e1b32" strokeWidth={1.2} strokeDasharray="2.4 2" />
                ))}
              <MarkerGlyph type={el.type} color={el.color} label={el.label} />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function pathFromPointsVB(pts, wavy) {
  return pathFromPoints(pts, wavy)
}
