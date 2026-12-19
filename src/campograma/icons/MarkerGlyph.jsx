import { COLORS } from '../diagramModel.js'

// Todos los glifos se dibujan centrados en (0,0) en unidades base (10 px = 1 m),
// pensados para colocarse dentro de un <g transform="translate(x,y) rotate(r)">.

function readableTextColor(hex) {
  if (!hex) return '#1c1418'
  const c = hex.replace('#', '')
  const r = parseInt(c.substring(0, 2), 16)
  const g = parseInt(c.substring(2, 4), 16)
  const b = parseInt(c.substring(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.6 ? '#1c1418' : '#ffffff'
}

// Silueta de la "ficha" (mismo diseño que la pizarra táctica noia-pizarra,
// calcado de su imagen de referencia ficha.png): contorno negro con el
// cuerpo (círculo recolorable por equipo) y dos "manos" triangulares en los
// extremos de sendos brazos, que indican hacia dónde encara el jugador
// cuando se rota la ficha.
const BODY_SILHOUETTE =
  '10.91,-13.69 6.84,-12.95 4.63,-12.21 2.77,-11.47 1.67,-10.73 -1.67,-9.99 -3.88,-9.25 -5.37,-8.51 -6.47,-7.77 -7.58,-7.03 -8.32,-6.29 -8.7,-5.55 -9.44,-4.81 -9.8,-4.07 -10.18,-3.33 -10.54,-2.59 -10.54,-1.85 -10.91,-1.11 -10.91,-0.37 -10.91,0.37 -10.91,1.11 -10.91,1.85 -10.91,2.59 -10.54,3.33 -10.54,4.07 -10.18,4.81 -9.8,5.55 -9.06,6.29 -8.7,7.03 -7.58,7.77 -6.84,8.51 -6.47,9.25 -6.47,9.99 -6.1,10.73 -5.74,11.47 -5.37,12.21 -5,12.95 -4.63,13.69 -3.88,14.43 -3.52,15.17 -2.77,15.91 -2.04,16.65 -1.29,17.39 -0.55,18.13 0.55,18.87 2.04,18.87 3.15,18.13 3.52,17.39 4.25,16.65 5,15.91 5.74,15.17 6.47,14.43 7.21,13.69 7.96,12.95 8.7,12.21 9.06,11.47 9.44,10.73 9.44,9.99 8.7,9.25 7.58,8.51 6.84,7.77 7.58,7.03 8.32,6.29 9.06,5.55 9.44,4.81 9.8,4.07 10.18,3.33 10.54,2.59 10.91,1.85 10.91,1.11 11.29,0.37 11.29,-0.37 13.88,-1.11 14.98,-1.85 15.36,-2.59 15.36,-3.33 15.36,-4.07 15.36,-4.81 15.36,-5.55 15.36,-6.29 15.36,-7.03 15.36,-7.77 15.36,-8.51 15.36,-9.25 15.36,-9.99 15.36,-10.73 15.36,-11.47 15.36,-12.21 14.98,-12.95 14.24,-13.69'

const HAND_UPPER = '6.47,-8.88 11.65,-9.99 11.65,-4.44'
const HAND_LOWER = '-2.04,11.1 5,11.1 1.11,14.8'

function PlayerGlyph({ color, label, goalkeeper }) {
  const fill = COLORS[color] || COLORS.rojo
  return (
    <g>
      <polygon points={BODY_SILHOUETTE} fill="#1c1418" />
      <circle r={7.4} fill={fill} stroke="#1c1418" strokeWidth={1.1} />
      <polygon points={HAND_UPPER} fill={fill} />
      <polygon points={HAND_LOWER} fill={fill} />
      {goalkeeper && <circle r={9.2} fill="none" stroke="#ffffff" strokeWidth={1.4} strokeDasharray="2.6 2.2" />}
      {label ? (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={7.2}
          fontWeight={700}
          fill={readableTextColor(fill)}
          fontFamily="Inter, sans-serif"
        >
          {label}
        </text>
      ) : null}
    </g>
  )
}

function ConeGlyph({ color }) {
  const fill = COLORS[color] || COLORS.rojo
  return (
    <g>
      <polygon points="0,-9 5,7 -5,7" fill={fill} stroke="#1c1418" strokeWidth={0.8} />
      <rect x={-6} y={6} width={12} height={2.2} fill={fill} stroke="#1c1418" strokeWidth={0.8} />
    </g>
  )
}

function FlatConeGlyph({ color }) {
  const fill = COLORS[color] || COLORS.granate
  return <ellipse rx={6.5} ry={3.2} fill={fill} stroke="#1c1418" strokeWidth={0.9} />
}

function BallGlyph() {
  return (
    <g>
      <circle r={5.5} fill="#ffffff" stroke="#1c1418" strokeWidth={1} />
      <polygon points="0,-2.6 2.4,-0.8 1.4,1.9 -1.4,1.9 -2.4,-0.8" fill="#1c1418" />
    </g>
  )
}

function HurdleGlyph({ color }) {
  const fill = COLORS[color] || COLORS.azul
  return (
    <g>
      <rect x={-9} y={-1.4} width={18} height={2.8} fill={fill} stroke="#1c1418" strokeWidth={0.6} />
      <rect x={-9.5} y={-1.4} width={3} height={9} fill="#2b2b2b" />
      <rect x={6.5} y={-1.4} width={3} height={9} fill="#2b2b2b" />
    </g>
  )
}

function LadderGlyph({ color }) {
  const stroke = COLORS[color] || COLORS.rojo
  const rungs = [-8, -4, 0, 4, 8]
  return (
    <g>
      <line x1={-4} y1={-10} x2={-4} y2={10} stroke="#1c1418" strokeWidth={1.1} />
      <line x1={4} y1={-10} x2={4} y2={10} stroke="#1c1418" strokeWidth={1.1} />
      {rungs.map((y) => (
        <line key={y} x1={-4} y1={y} x2={4} y2={y} stroke={stroke} strokeWidth={1.8} />
      ))}
    </g>
  )
}

function DummyGlyph() {
  return (
    <g fill="#f3f0ee" stroke="#1c1418" strokeWidth={0.8}>
      <circle cx={0} cy={-8} r={2.6} />
      <rect x={-4} y={-5.5} width={8} height={11} rx={2} fill="#6e1b32" stroke="#1c1418" />
      <rect x={-3.5} y={5.5} width={7} height={5.5} rx={1.4} />
    </g>
  )
}

// Minigoal: portería pequeña para tareas de espacio reducido / multiporterías.
function GoalGlyph({ color }) {
  const raw = COLORS[color] || COLORS.azul
  const stroke = raw === '#ffffff' ? '#1c1418' : raw
  return (
    <g fill="none" stroke={stroke} strokeWidth={1.5}>
      <rect x={-7} y={-4.5} width={14} height={9} />
      <line x1={-7} y1={-4.5} x2={-5.2} y2={-2.8} />
      <line x1={7} y1={-4.5} x2={5.2} y2={-2.8} />
      <line x1={-7} y1={4.5} x2={-5.2} y2={2.8} />
      <line x1={7} y1={4.5} x2={5.2} y2={2.8} />
    </g>
  )
}

// Portería reglamentaria: marco más grande, con red, para tareas de finalización real.
function GoalGlyphLarge({ color }) {
  const raw = COLORS[color] || COLORS.negro
  const stroke = raw === '#ffffff' ? '#1c1418' : raw
  const netLines = []
  for (let i = -13; i <= 13; i += 4.3) {
    netLines.push(<line key={`v${i}`} x1={i} y1={-8} x2={i} y2={8} stroke={stroke} strokeWidth={0.4} opacity={0.55} />)
  }
  for (let j = -8; j <= 8; j += 4) {
    netLines.push(<line key={`h${j}`} x1={-13} y1={j} x2={13} y2={j} stroke={stroke} strokeWidth={0.4} opacity={0.55} />)
  }
  return (
    <g>
      <rect x={-13} y={-8} width={26} height={16} fill="#ffffff" fillOpacity={0.12} stroke={stroke} strokeWidth={2.2} />
      {netLines}
      <line x1={-13} y1={-8} x2={-9.5} y2={-4.8} stroke={stroke} strokeWidth={1.6} />
      <line x1={13} y1={-8} x2={9.5} y2={-4.8} stroke={stroke} strokeWidth={1.6} />
      <line x1={-13} y1={8} x2={-9.5} y2={4.8} stroke={stroke} strokeWidth={1.6} />
      <line x1={13} y1={8} x2={9.5} y2={4.8} stroke={stroke} strokeWidth={1.6} />
    </g>
  )
}

function TextGlyph({ label, color }) {
  const fill = COLORS[color] || COLORS.negro
  return (
    <text textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={700} fill={fill} fontFamily="Oswald, sans-serif">
      {label || 'Texto'}
    </text>
  )
}

export default function MarkerGlyph({ type, color, label }) {
  switch (type) {
    case 'jugador':
      return <PlayerGlyph color={color} label={label} />
    case 'portero':
      return <PlayerGlyph color={color} label={label} goalkeeper />
    case 'cono':
      return <ConeGlyph color={color} />
    case 'conoPlano':
      return <FlatConeGlyph color={color} />
    case 'balon':
      return <BallGlyph />
    case 'valla':
      return <HurdleGlyph color={color} />
    case 'escalera':
      return <LadderGlyph color={color} />
    case 'maniqui':
      return <DummyGlyph />
    case 'porteria':
      return <GoalGlyph color={color} />
    case 'porteriaGrande':
      return <GoalGlyphLarge color={color} />
    case 'texto':
      return <TextGlyph color={color} label={label} />
    default:
      return null
  }
}
