// Convierte el <svg> del campograma en PNG (data URL). Inserta el fondo de pista como data URL
// porque un SVG renderizado como imagen no puede cargar recursos externos.
export async function aDataUrl(href: string) {
  const b = await (await fetch(href)).blob()
  return await new Promise<string>(res => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b) })
}
export async function svgAPng(svg: SVGSVGElement, escala = 800 / Math.max(svg.viewBox.baseVal.width, svg.viewBox.baseVal.height)): Promise<string> {
  const clon = svg.cloneNode(true) as SVGSVGElement
  for (const im of Array.from(clon.querySelectorAll('image'))) {
    const h = im.getAttribute('href') || im.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    if (h && !h.startsWith('data:')) im.setAttribute('href', await aDataUrl(h))
  }
  const vb = svg.viewBox.baseVal; const w = Math.round(vb.width * escala), h = Math.round(vb.height * escala)
  clon.setAttribute('width', String(w)); clon.setAttribute('height', String(h)); clon.removeAttribute('style')
  if (!clon.getAttribute('xmlns')) clon.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clon)], { type: 'image/svg+xml;charset=utf-8' }))
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo renderizar el esquema')); i.src = url })
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url)
  return c.toDataURL('image/png')
}
