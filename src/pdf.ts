import { getDocument, PDFWorker } from 'pdfjs-dist'
import Worker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker&inline'

// Large-format competition sheets must be scaled before allocating the bitmap.
export async function readSheet(file: File) {
  const data = await file.arrayBuffer()
  const port = new Worker()
  const worker = PDFWorker.create({ port })
  const task = getDocument({ data, worker, useWasm: false })
  task.onPassword = () => {
    void task.destroy()
  }
  try {
    const pdf = await task.promise
    const page = await pdf.getPage(1)
    const { width, height } = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 2400 / Math.max(width, height) })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
    const png = canvas.toDataURL()
    return png.length < 10000000 ? png : canvas.toDataURL('image/jpeg', 0.95)
  } catch {
    throw new Error('PDF tidak dapat dibuka. Gunakan PDF tanpa kata sandi.')
  } finally {
    await task.destroy()
    worker.destroy()
    port.terminate()
  }
}
