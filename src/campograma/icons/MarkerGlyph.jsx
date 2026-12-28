import { COLORS } from '../diagramModel.js'
import { URLS, FICHAS, FICHA_DE, BALON, FITBALL, PULGADA } from '../fichas.js'

// Todos los glifos se dibujan centrados en (0,0) en unidades base,
// pensados para colocarse dentro de un <g transform="translate(x,y) rotate(r)">.

const club = (nombre, w, h, extra) => <image href={URLS[nombre]} x={(-w * PULGADA) / 2} y={(-h * PULGADA) / 2} width={w * PULGADA} height={h * PULGADA} preserveAspectRatio="none" {...extra} />

// Ficha del club: el PNG se gira para que rotation 0 mire hacia arriba.
function PlayerGlyph({ color, label }) {
  const nombre = FICHA_DE[color] || 'rojo', [w, h, mira] = FICHAS[nombre]
  return (
    <g>
      {club(nombre, w, h, { transform: `rotate(${-mira})` })}
      {label ? (
        <text textAnchor="middle" dominantBaseline="central" fontSize={6.5} fontWeight={700} fill={nombre === 'amarillo' ? '#1c1418' : '#ffffff'} fontFamily="Inter, sans-serif">
          {label}
        </text>
      ) : null}
    </g>
  )
}

// El JPG del cono trae fondo blanco: multiply lo funde con la pista.
const ConeGlyph = ({ escala = 1 }) => club('cono', .13 * escala, .158 * escala, { style: { mixBlendMode: 'multiply' } })

// Pelota grande de gimnasio: aros y brillo.
function FitballGlyph({ color }) {
  const r = (FITBALL * PULGADA) / 2
  return (
    <g fill="none" stroke="#1c1418">
      <circle r={r} fill={COLORS[color] || COLORS.azul} strokeWidth={0.8} />
      <ellipse rx={r} ry={r * 0.62} strokeWidth={0.6} opacity={0.45} />
      <ellipse rx={r} ry={r * 0.22} strokeWidth={0.6} opacity={0.45} />
      <ellipse cx={-r * 0.35} cy={-r * 0.5} rx={r * 0.28} ry={r * 0.17} fill="#ffffff" stroke="none" opacity={0.85} />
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
      return <PlayerGlyph color={color} label={label} />
    case 'cono':
      return <ConeGlyph />
    case 'conoPlano':
      return <ConeGlyph escala={.75} />
    case 'balon':
      // El círculo invisible agranda la zona para cogerlo con el dedo.
      return <g><circle r={7} fill="transparent" />{club('balon', BALON, BALON)}</g>
    case 'fitball':
      return <FitballGlyph color={color} />
    case 'valla':
      return <HurdleGlyph color={color} />
    case 'escalera':
      return <LadderGlyph color={color} />
    case 'maniqui':
      return <DummyGlyph />
    case 'porteria':
      return club('porteria', .24, .54)
    case 'porteriaGrande':
      return club('porteria', .394, .889)
    case 'texto':
      return <TextGlyph color={color} label={label} />
    default:
      return null
  }
}
