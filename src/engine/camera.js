import { mix } from './timeline.js'

export class Camera {
  follow = 0

  constructor(stage) {
    this.stage = stage
  }

  resize() {
    this.editorLeft = this.stage.offsetLeft
  }

  draw(shot, track, blend, reset, viewport, reduced) {
    const portrait = viewport.width / viewport.height < 0.85
    this.follow = reset ? track : mix(this.follow, track, blend * 0.56)
    const scale = reduced ? 1 : portrait ? mix(0.96, shot.zoom, 0.33) : shot.zoom
    const drift = (this.follow - 0.34) * Math.max(0, scale - 1) * -viewport.width * 0.145
    const center = viewport.width * 0.5
    const textInset = this.editorLeft + Math.min(96, viewport.width * (portrait ? 0.075 : 0.054))
    const leftLimit = (portrait ? 18 : 34) - (center + (textInset - center) * scale)
    const x = reduced ? 0 : Math.max(leftLimit, shot.x * viewport.width * (portrait ? 0.48 : 1) + drift)
    const y = reduced ? 0 : shot.y * viewport.height
    const tilt = reduced ? 0 : shot.tilt * (portrait ? 0.42 : 1)
    this.stage.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) +
      'px,0) rotate(' + tilt.toFixed(2) + 'deg) scale(' + scale.toFixed(4) + ')'
  }
}
