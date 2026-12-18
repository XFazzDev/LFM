export const paperMargin = 5
// Hand-traced in the coordinate system of the supplied portrait screenshot.
export function drawTechnowars(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(400, 0)
  ctx.scale(0.82, 0.82)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3.2
  const half = new Path2D(`
   M-99 66V92 M-111 66H-87 M-110 103H-170V143L-148 165H-170L-148 188H-170L-148 210H-170L-148 232H-170L-159 243V268
   M-174 268H-144L-174 299H-144Z M-159 299V328H-108 C-108 356 -68 356 -68 328 V298
   c-18 0 -18 -20 0 -20 c-18 0 -18 -20 0 -20 c-18 0 -18 -20 0 -20 c-18 0 -18 -20 0 -20 c-18 0 -18 -20 0 -20
   V154H-16V186 M0 186H-31V224Q-30 250 0 250
   M0 282H-16V313H0L-38 371H0 M-18 342H-34
   M-16 371V402H-64 M-134 402H-159V422 M-171 422H-147V521H-171Z
   M-159 521V542H-99V512 M-99 490V466H-39 M-118 501H-110 M-88 501H-79
   M-39 454V496 M-52 495H-26 M-39 496L-50 508H-28Z
   M-39 508V522L-32 529L-44 540L-34 550L-44 560L-34 570L-39 577V591
   C-10 591 -5 624 -39 624 C-66 624 -66 656 -39 656 V708
   M-24 708H-100V604H-159V708 M-131 604V619 M-66 708V693 M-172 708H-146`)
  for (const sign of [1, -1]) {
    ctx.save()
    ctx.scale(sign, 1)
    ctx.stroke(half)
    for (const y of [103, 501]) {
      ctx.beginPath()
      ctx.arc(-99, y, 11.5, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.setLineDash([8, 5])
    ctx.stroke(new Path2D('M-134 402H-64'))
    ctx.restore()
  }
  ctx.stroke(new Path2D('M0 250V282'))
  ctx.restore()
}
export function decorateGates(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.strokeStyle = '#e85555'
  ctx.setLineDash([3, 2])
  ctx.lineWidth = 0.6
  ctx.strokeRect(210 + paperMargin, paperMargin, 380 - 2 * paperMargin, 640 - 2 * paperMargin)
  ctx.setLineDash([])
  ctx.translate(400, 0)
  ctx.scale(0.82, 0.82)
  for (const sign of [1, -1]) {
    ctx.scale(sign, 1)
    ctx.fillStyle = sign === 1 ? '#ec2131' : '#ffd000'
    for (const [x, y] of [
      [-99, 42],
      [-159, 735],
    ]) {
      ctx.beginPath()
      ctx.arc(x, y, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.setLineDash([1.5, 2])
    ctx.lineWidth = 1
    ctx.strokeStyle = '#e85555'
    ctx.stroke(new Path2D('M-40 111V125 M-69 433V447 M-69 385H-39 M-15 680H0'))
  }
  ctx.restore()
}
