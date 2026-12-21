import MarkerGlyph from './MarkerGlyph.jsx'

// Miniatura autónoma de un glifo, para botones de paleta.
export default function PaletteIcon({ type, color, size = 26 }) {
  return (
    <svg width={size} height={size} viewBox={type.startsWith('porteria') ? '-18 -18 36 36' : '-11 -11 22 22'} aria-hidden="true">
      <MarkerGlyph type={type} color={color} label={type === 'jugador' ? '9' : ''} />
    </svg>
  )
}
