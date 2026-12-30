import { clamp } from './timeline.js'

// A selected file can have container padding at the excerpt boundary.
const durationTolerance = 0.05

export class Playback {
  #element = null
  #attempt = 0
  #clock = 'silent'
  #anchor = 0
  #requestedAt = 0
  #validated = false
  #loaded = false
  #verified = false
  #muted = false
  time = 0
  playing = false

  constructor(onStatus) {
    this.onStatus = onStatus
  }

  get ready() { return this.#verified }
  get muted() { return this.#muted }
  set muted(value) {
    this.#muted = value
    if (this.#element) this.#element.muted = value
  }

  configure(options, duration, source) {
    this.playing = false
    this.#release()
    this.time = 0
    this.options = options
    this.limit = duration
    this.offset = options.mode === 'excerpt' ? 0 : options.offset
    this.segmentEnd = Math.min(options.duration, duration)
    if (!source) return

    const element = new Audio()
    this.#element = element
    element.preload = 'auto'
    element.muted = this.#muted
    element.addEventListener('loadedmetadata', () => {
      if (element === this.#element && this.#validate(element.duration)) {
        this.#position(element, this.time)
        this.#updateGain(element)
      }
    })
    const confirmBuffer = () => {
      if (element !== this.#element || this.#loaded || !this.#validated || element.seeking ||
          element.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return
      this.#loaded = true
      this.onStatus('loaded')
    }
    element.addEventListener('canplay', confirmBuffer)
    element.addEventListener('seeked', confirmBuffer)
    element.addEventListener('error', () => {
      if (element === this.#element) this.#reject('Could not decode this audio file. Try another copy or format.')
    })
    element.src = source
  }

  #validate(length) {
    if (!Number.isFinite(length) || this.offset >= length) {
      const hint = this.options.mode === 'full' ? 'Choose a smaller offset or open the file as a trimmed excerpt.' : 'Choose a readable audio excerpt.'
      this.#reject('The audio start is outside the file. ' + hint)
      return false
    }
    if (this.offset + this.options.duration > length + durationTolerance) {
      const available = (length - this.offset).toFixed(2)
      const hint = this.options.mode === 'full' ? ' Open a pre-trimmed file as a trimmed excerpt.' : ' Choose a longer excerpt or shorten the segment in your cue sheet.'
      this.#reject('The selected segment needs ' + this.options.duration + 's. Only ' + available + 's are available after the start.' + hint)
      return false
    }
    this.#validated = true
    return true
  }

  #park() {
    this.#attempt++
    this.#element?.pause()
    this.#clock = 'silent'
    this.#anchor = performance.now() - this.time * 1000
  }

  #release() {
    this.#park()
    const old = this.#element
    this.#element = null
    this.#validated = this.#loaded = this.#verified = false
    if (old) {
      old.removeAttribute('src')
      old.load()
    }
  }

  #reject(message) {
    this.#release()
    this.onStatus('error', message)
  }

  #position(element, time) {
    const target = this.offset + time
    if (Math.abs(element.currentTime - target) > 0.001) element.currentTime = target
  }

  #playMedia(element) {
    const attempt = ++this.#attempt
    this.#clock = 'starting'
    this.#requestedAt = performance.now()
    element.play().then(() => {
      if (attempt !== this.#attempt) return
      if (!this.#validated && !this.#validate(element.duration)) return
      this.#clock = 'media'
      if (!this.#verified) {
        this.#verified = true
        this.onStatus('playing')
      }
    }, () => {
      if (attempt === this.#attempt) this.#reject('Audio could not start in this browser. The film can continue silently.')
    })
  }

  #updateGain(element) {
    const { fadeIn, fadeOut } = this.options
    const attack = fadeIn ? clamp(this.time / fadeIn) : 1
    const release = fadeOut ? clamp((this.segmentEnd - this.time) / fadeOut) : 1
    const gain = Math.min(attack, release)
    if (element.volume !== gain) element.volume = gain
  }

  seek(time) {
    this.time = clamp(time, 0, this.limit)
    this.#anchor = performance.now() - this.time * 1000
    const element = this.#element
    if (element && this.time < this.segmentEnd) {
      this.#position(element, this.time)
      this.#updateGain(element)
      if (this.playing && this.#clock === 'silent') this.#playMedia(element)
    } else if (this.#clock !== 'silent') {
      this.#park()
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
    this.#park()
  }

  now(timestamp = performance.now()) {
    if (!this.playing) return this.time
    const element = this.#element
    if (this.#clock === 'media' && !element.seeking) {
      this.time = clamp(element.currentTime - this.offset, 0, this.segmentEnd)
      this.#updateGain(element)
      if (element.ended || this.time >= this.segmentEnd) this.#park()
    } else if (this.#clock === 'silent') {
      this.time = clamp((timestamp - this.#anchor) / 1000, 0, this.limit)
    } else if (this.#clock === 'starting' && timestamp - this.#requestedAt > 6000) {
      this.#reject('Audio took too long to start. The film can continue silently.')
    }
    if (this.time >= this.limit) {
      this.playing = false
      this.#park()
    }
    return this.time
  }
}
