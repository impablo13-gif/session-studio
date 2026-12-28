/** Esfuerzo percibido de la sesión, de 1 a 10. Pulsar el elegido lo quita. */
export default function Rpe({ valor, onCambiar, clase = '' }: { valor?: number; onCambiar: (v: number | undefined) => void; clase?: string }) {
  return <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10" role="group" aria-label="Esfuerzo percibido, de 1 a 10">{Array.from({ length: 10 }, (_, i) => i + 1).map(n =>
    <button key={n} className={'btn !justify-center ' + (valor === n ? 'btn-p' : clase)} aria-pressed={valor === n} onClick={() => onCambiar(valor === n ? undefined : n)}>{n}</button>)}</div>
}
