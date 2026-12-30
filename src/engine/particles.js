import { clamp, nextIndex, random, sampleShot } from './timeline.js'

export class Hearts {
  constructor(canvas) {
    this.canvas = canvas
    this.context = canvas.getContext('2d')
    this.shape = new Path2D('M0 0.78 C-0.24 0.55 -1 0.07 -1 -0.43 C-1 -1 -0.31 -1.11 0 -0.62 C0.31 -1.11 1 -1 1 -0.43 C1 0.07 0.24 0.55 0 0.78 Z')
  }

  load(timeline) {
    const next = random(161082)
    this.dust = []
    const shot = {}
    for (let time = 7; time < timeline.duration + 10; time += 0.26) {
      sampleShot(timeline.shots, Math.min(time, timeline.duration), shot)
      if (next() < shot.hearts * 0.64) this.dust.push(this.#make(time, next))
    }
    for (const { at, count } of timeline.heartBursts ?? []) {
      for (let index = 0; index < count; index++) this.dust.push(this.#make(at + index * 0.08, next, true))
    }
    this.dust.sort((a, b) => a.at - b.at)
    this.burst = Array.from({ length: 15 }, (_, index) => this.#make(index * 0.075, next, true))
  }

  resize(width, height) {
    this.width = width
    this.height = height
    this.ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.round(width * this.ratio)
    this.canvas.height = Math.round(height * this.ratio)
  }

  #make(at, next, burst = false) {
    const side = next() < 0.5 ? -1 : 1
    return {
      at,
      x: 0.5 + side * (0.24 + next() * 0.23),
      y: 0.77 + next() * 0.21,
      drift: (next() - 0.5) * 0.17,
      rise: 0.21 + next() * 0.33,
      life: 3.9 + next() * 3.6,
      size: (burst ? 2.7 : 1.45) + next() * 3.0,
      opacity: (burst ? 0.32 : 0.20) + next() * 0.46,
      rotation: (next() - 0.5) * 1.3,
      color: ['#dc88a5', '#f3b3c6', '#b986ab'][Math.floor(next() * 3)],
    }
  }

  draw(time, answerTime, reduced) {
    const ctx = this.context
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    if (reduced) return
    const first = nextIndex(this.dust, time - 7.5)
    for (let index = first; index < this.dust.length && this.dust[index].at <= time; index++) {
      this.#paint(this.dust[index], time - this.dust[index].at)
    }
    if (answerTime >= 0) for (const particle of this.burst) this.#paint(particle, answerTime - particle.at)
  }

  #paint(particle, age) {
    if (age < 0 || age >= particle.life) return
    const progress = age / particle.life
    const { x, y, drift, rise, size, opacity, color, rotation } = particle
    const ctx = this.context
    ctx.save()
    ctx.translate((x + drift * progress + Math.sin(progress * 5) * 0.015) * this.width, (y - rise * progress) * this.height)
    ctx.rotate(rotation + 0.42 * progress)
    ctx.scale(size, size)
    ctx.globalAlpha = opacity * clamp(progress * 7) * clamp((1 - progress) * 2.4)
    ctx.fillStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = 9
    ctx.fill(this.shape)
    ctx.restore()
  }
}
