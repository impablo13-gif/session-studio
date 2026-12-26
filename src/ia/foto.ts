import type { Imagen } from './gemini'
/** Reduce la foto y la pasa a JPEG: menos datos enviados y más rápido. */
export async function prepararFoto(f: File, lado = 1600): Promise<Imagen> {
  const bmp = await createImageBitmap(f).catch(() => { throw new Error(`No se puede abrir «${f.name}». Prueba con una foto JPG o PNG.`) })
  const k = Math.min(1, lado / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close()
  return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] }
}
