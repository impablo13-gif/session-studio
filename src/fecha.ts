/** Fecha local en ISO (AAAA-MM-DD). `toISOString()` da la de UTC: de madrugada en España sería el día anterior. */
export const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const hoyISO = () => isoLocal(new Date())
