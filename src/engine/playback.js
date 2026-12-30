import { clamp } from './timeline.js'

// With audio, buffering holds the frame. After the segment ends, the silent clock
// continues from the last media frame so the film and its prompt can finish.
export class Playback {
  #element = new Audio()
  #source = null
  #attempt = 0
  #mode = 'silent'
  #anchor = 0
  #playRequestedAt = 0
  #until = 0
  time = 0
  playing = false

  constructor(onError) {
    this.onError = onError
    this.#element.preload = 'metadata'
    this.#element.addEventListener('error', () => {
      if (this.#source) this.#fallBack(true)
    })
  }

  get ready() { return Boolean(this.#source) }
  get muted() { return this.#element.muted }
  set muted(value) { this.#element.muted = value }

  configure(audio, duration, source) {
    this.pause()
    this.options = audio
    this.limit = duration
    this.#until = Math.min(audio.duration, duration)
    if (source !== this.#source) {
      this.#source = source
      if (source) this.#element.src = source
      else this.#element.removeAttribute('src')
      this.#element.load()
    }
    this.seek(0)
  }

  #fallBack(failed = false) {
    this.#attempt++
    this.#element.pause()
    this.#mode = 'silent'
    this.#anchor = performance.now() - this.time * 1000
    if (failed) {
      this.#source = null
      this.#element.removeAttribute('src')
      this.#element.load()
      this.onError()
    }
  }

  #playMedia() {
    const attempt = ++this.#attempt
    this.#mode = 'loading'
    this.#playRequestedAt = performance.now()
    this.#element.play().then(() => {
      if (attempt === this.#attempt) this.#mode = 'audio'
    }, () => {
      if (attempt === this.#attempt) this.#fallBack(true)
    })
  }

  #updateGain() {
    const { fadeIn, fadeOut } = this.options
    const attack = fadeIn ? clamp(this.time / fadeIn) : 1
    const release = fadeOut ? clamp((this.#until - this.time) / fadeOut) : 1
    const gain = Math.min(attack, release)
    if (this.#element.volume !== gain) this.#element.volume = gain
  }

  seek(time) {
    this.time = clamp(time, 0, this.limit)
    this.#anchor = performance.now() - this.time * 1000
    if (this.#source && this.time < this.#until) {
      this.#updateGain()
      const mediaTime = this.options.offset + this.time
      if (Number.isFinite(this.#element.duration) && mediaTime >= this.#element.duration) {
        this.#fallBack(mediaTime === this.options.offset)
      } else {
        if (Math.abs(this.#element.currentTime - mediaTime) > 0.01) this.#element.currentTime = mediaTime
        if (this.playing && this.#mode === 'silent') this.#playMedia()
      }
    } else if (this.#mode !== 'silent') {
      this.#fallBack()
    }
  }

  play() {
    if (this.playing || this.time >= this.limit) return
    this.playing = true
    this.seek(this.time)
  }

  pause() {
    if (!this.playing) return
    this.now()
    this.playing = false
    this.#fallBack()
  }

  now(timestamp = performance.now()) {
    if (!this.playing) return this.time
    if (this.#mode === 'audio') {
      this.time = clamp(this.#element.currentTime - this.options.offset, 0, this.#until)
      this.#updateGain()
      if (this.#element.ended || this.time >= this.#until) this.#fallBack()
    } else if (this.#mode === 'silent') {
      this.time = clamp((timestamp - this.#anchor) / 1000, 0, this.limit)
    } else if (timestamp - this.#playRequestedAt > 3500) {
      this.#fallBack(true)
    }
    if (this.time >= this.limit) {
      this.playing = false
      this.#fallBack()
    }
    return this.time
  }
}
