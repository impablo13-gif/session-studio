// Una ficha en edición avisa antes de que se cierre o se cambie de pantalla con texto sin guardar.
let pendiente = false
export const marcarPendiente = (v: boolean) => { pendiente = v }
/** true si se puede salir: no hay nada sin guardar o el usuario acepta perderlo. */
export function puedoSalir(): boolean {
  if (pendiente && !confirm('Hay cambios sin guardar en la tarea. ¿Salir y perderlos?')) return false
  pendiente = false
  return true
}
