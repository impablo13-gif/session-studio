// Exporta el <svg> del campograma a un PNG descargable, renderizándolo a
// escala fija sobre un <canvas> oculto.

export function exportSvgToPng(svgElement, filename, scale = 3) {
  if (!svgElement) return
  const clone = svgElement.cloneNode(true)
  const vb = svgElement.viewBox.baseVal
  const width = Math.round(vb.width * scale)
  const height = Math.round(vb.height * scale)
  clone.setAttribute('width', width)
  clone.setAttribute('height', height)
  clone.removeAttribute('style')

  const svgText = new XMLSerializer().serializeToString(clone)
  const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(svgBlob)

  const img = new Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, width, height)
    URL.revokeObjectURL(url)

    canvas.toBlob((blob) => {
      const pngUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = pngUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(pngUrl)
    }, 'image/png')
  }
  img.src = url
}
