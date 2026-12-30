import { clamp, mix, smooth } from './timeline.js'

export class Camera {
  x = 0
  y = 0
  scale = 1

  constructor(stage, desk, filename) {
    this.stage = stage
    this.desk = desk
    this.filename = filename
  }

  draw(shot, frame, blend, reset, { width, height }, reduced) {
    if (!frame) return
    const portrait = width / height <= 0.85
    const tight = reduced ? 0 : clamp((shot.zoom - 0.93) / 0.92)
    const margin = portrait ? 17 : width * 0.06
    const previous = portrait ? frame.previousWidth * (1 - smooth((tight - 0.12) / 0.30)) : 0
    const fitWidth = Math.max(frame.fitWidth, frame.end - frame.start, previous, 1)
    const fit = (width - 2 * margin) / fitWidth
    const zoom = portrait ? mix(0.98, shot.zoom, 0.49) : shot.zoom
    const targetScale = Math.min(reduced ? 1 : zoom, fit)
    this.scale = reset ? targetScale : Math.min(fit, mix(this.scale, targetScale, blend))
    const tilt = reduced ? 0 : (shot.tilt - 0.65) * (portrait ? 0.38 : 1)
    const angle = tilt * Math.PI / 180
    const cosine = Math.cos(angle) * this.scale
    const sine = Math.sin(angle) * this.scale
    const projectX = (x) => x * cosine - frame.cursorY * sine
    const projectY = frame.cursorX * sine + frame.cursorY * cosine
    const start = projectX(frame.start)
    const end = projectX(Math.max(frame.end, frame.start + previous))
    const cursor = projectX(frame.cursorX)

    // Track the caret more closely as the camera pushes in. The safe area
    // keeps the beginning of the visible line and the caret in the frame.
    const targetLeft = width * (portrait ? 0.13 : 0.22) - start
    const targetCursor = width * (portrait ? 0.53 : 0.60) - cursor
    const targetX = reduced ? targetLeft : mix(targetLeft, targetCursor, 0.32 + tight * 0.50) + shot.x * width
    const terminalLift = reduced ? 0 : shot.terminal * 0.12
    const targetY = height * ((portrait ? 0.47 : 0.43) - terminalLift) + (reduced ? 0 : shot.y * height) - projectY
    const desiredX = reset ? targetX : mix(this.x, targetX, blend)
    const desiredY = reset ? targetY : mix(this.y, targetY, blend)
    this.x = clamp(desiredX, margin - start, Math.max(margin - start, width - margin - end))
    this.y = clamp(desiredY, height * 0.24 - projectY, height * 0.62 - projectY)
    this.stage.style.transform = 'translate3d(' + this.x.toFixed(2) + 'px,' + this.y.toFixed(2) +
      'px,0) rotate(' + tilt.toFixed(2) + 'deg) scale(' + this.scale.toFixed(4) + ')'

    const push = tight * (1 - shot.terminal)
    this.desk.style.transform = 'translate3d(0,' + (push * height * (portrait ? 0.018 : 0.115)).toFixed(1) +
      'px,0) scale(' + (1 + push * (portrait ? 0.035 : 0.18)).toFixed(3) + ')'
    this.filename.style.opacity = (shot.scene * (1 - tight) * (1 - shot.terminal) * 0.8).toFixed(3)
  }
}
