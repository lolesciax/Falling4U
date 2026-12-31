import { lyricParts } from './lyrics.js'

export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value))
export const mix = (from, to, progress) => from + (to - from) * progress
export const smooth = (value) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

const shotFields = ['zoom', 'x', 'y', 'tilt', 'scene', 'keys', 'light', 'hearts', 'fringe', 'terminal']
const shotRanges = { zoom: [0.7, 2], x: [-0.2, 0.2], y: [-0.2, 0.2], tilt: [-8, 8] }
const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
export const characters = (text) => Array.from(segmenter.segment(text), ({ segment }) => segment)
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max

export function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Index of the first item strictly after time.
export function nextIndex(items, time, field = 'at') {
  let low = 0
  let high = items.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (items[mid][field] <= time) low = mid + 1
    else high = mid
  }
  return low
}

export function createFilm(defaultTimeline, defaultContent, overrides = {}) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new Error('A cue sheet must be a JSON object.')
  }
  const updates = overrides.timeline
  const timeline = {
    ...defaultTimeline,
    ...updates,
    audio: { ...defaultTimeline.audio, ...updates?.audio },
    finale: { ...defaultTimeline.finale, ...updates?.finale },
  }
  const content = { ...defaultContent, ...overrides.content }
  if (Object.hasOwn(overrides, 'cues') || Object.hasOwn(overrides.content ?? {}, 'cues')) {
    content.cues = overrides.cues ?? overrides.content?.cues
    delete content.lyrics
  }
  if (Object.hasOwn(overrides, 'lyrics')) content.lyrics = overrides.lyrics
  const { duration, audio, finale, shots, heartBursts = [] } = timeline
  if (!finite(duration, 4, 3600) || !finite(audio.offset, 0, 86400) || !finite(audio.duration, 0.1, 3600)) {
    throw new Error('Check the film duration and audio offset or duration.')
  }
  if (!['full', 'excerpt'].includes(audio.mode)) {
    throw new Error('Choose full or excerpt as the soundtrack mode.')
  }
  if (![audio.fadeIn, audio.fadeOut].every((fade) => fade === undefined || finite(fade, 0, 30))) {
    throw new Error('Audio fades must be between 0 and 30 seconds.')
  }
  if (audio.file !== null && (typeof audio.file !== 'string' || !/^audio\/[\w./ -]+$/.test(audio.file) || audio.file.includes('..'))) {
    throw new Error('Use a file path inside public/audio or open audio from your device.')
  }
  if (!finite(finale.start, 0, duration) || !finite(finale.questionStart, finale.start, duration) ||
      !finite(finale.questionDuration, 0.1, duration) ||
      !finite(finale.choicesAt, finale.questionStart + finale.questionDuration, duration)) {
    throw new Error('The finale timings must end within the film duration.')
  }
  if (!Array.isArray(shots) || !shots.length || shots[0]?.at !== 0 ||
      shots.some((shot, index) => !shot || !finite(shot.at, 0, duration) ||
        (index > 0 && shot.at <= shots[index - 1].at) ||
        shotFields.some((key) => !finite(shot[key], ...(shotRanges[key] ?? [0, 1]))))) {
    throw new Error('Camera shots must start at zero and contain ordered, complete keyframes.')
  }
  if (!Array.isArray(heartBursts) || heartBursts.length > 60 ||
      heartBursts.some((cue) => !cue || !finite(cue.at, 0, duration) || !Number.isInteger(cue.count) || !finite(cue.count, 1, 16))) {
    throw new Error('Each heart burst needs a time in the film and between 1 and 16 hearts.')
  }
  for (const key of ['filename', 'command', 'instruction', 'question', 'yes', 'no']) {
    if (typeof content[key] !== 'string' || !content[key].trim() || content[key].length > 240) {
      throw new Error('Check the text for ' + key + '.')
    }
  }
  const events = []
  if (Object.hasOwn(content, 'lyrics')) {
    const lines = compileLyrics(content.lyrics, Math.min(finale.start, audio.duration), events)
    return { timeline, content, events, lines }
  }
  if (!Array.isArray(content.cues) || !content.cues.length || content.cues.length > 180) {
    throw new Error('A cue sheet needs between 1 and 180 typing cues.')
  }

  let previousEnd = 0
  const lines = content.cues.map((cue, index) => {
    if (!cue || typeof cue.text !== 'string' || cue.text.length > 300 ||
        /[\r\n\t]/.test(cue.text) || !finite(cue.at, previousEnd, finale.start) ||
        !finite(cue.duration, 0.05, finale.start - cue.at) ||
        (cue.emphasis !== undefined && (!Array.isArray(cue.emphasis) ||
          cue.emphasis.some((word) => typeof word !== 'string' || !word.trim())))) {
      throw new Error('Check the text and timing of typing cue ' + (index + 1) + '.')
    }
    previousEnd = cue.at + cue.duration
    const randomValue = random(1741 + index * 743)
    const letters = characters(cue.text)
    const firstLetter = cue.text.search(/\S/u)
    const indentation = firstLetter < 0 ? letters.length : firstLetter
    const enterTime = index ? Math.min(0.13, cue.duration * 0.22) : 0
    const rests = letters.slice(indentation).map((char, column) => {
      const hesitation = column > 3 && randomValue() < 0.075 ? 95 : 0
      const base = 35 + randomValue() * 50
      return base + (char === ' ' ? 47 : /[;.,{}]/.test(char) ? 52 : 0) + hesitation
    })
    const totalRest = rests.reduce((sum, rest) => sum + rest, 0)
    let elapsed = 0
    let length = indentation
    if (index) events.push({ at: cue.at, key: 'Enter' })
    const typed = rests.map((rest, column) => {
      elapsed += rest
      const at = column === rests.length - 1
        ? cue.at + cue.duration
        : cue.at + enterTime + (cue.duration - enterTime) * (elapsed / totalRest)
      const key = letters[indentation + column]
      length += key.length
      events.push({ at, key })
      return { at, length }
    })
    return { ...cue, indentation, typed }
  })
  return { timeline, content, events, lines }
}

function compileLyrics(phrases, limit, events) {
  if (!Array.isArray(phrases) || phrases.length > 180) {
    throw new Error('Supply up to 180 timed lyric phrases.')
  }
  let previousEnd = 0
  return phrases.map((phrase, index) => {
    const { words } = phrase ?? {}
    if (!Array.isArray(words) || !words.length || words.length > 32) {
      throw new Error('Supply the words for lyric phrase ' + (index + 1) + '.')
    }
    const priorPhraseEnd = previousEnd
    for (const word of words) {
      if (!word || typeof word.text !== 'string' || !/^\S{1,64}$/u.test(word.text) ||
          !finite(word.start, previousEnd, limit) || !finite(word.end, word.start, limit) ||
          word.start === word.end) {
        throw new Error('Check the word text and excerpt-relative timings in lyric phrase ' + (index + 1) + '.')
      }
      previousEnd = word.end
    }
    const parts = lyricParts(phrase)
    const at = Math.max(priorPhraseEnd, words[0].start - 0.13)
    const typed = []
    let length = 0
    if (index) events.push({ at, key: 'Enter' })
    let nextWord = 0
    for (const part of parts) {
      part.start = length
      const letters = characters(part.text)
      const word = words[part.word]
      // Syntax occupies the gaps between vocals. Letter timings are
      // interpolated within the measured word interval.
      const start = word?.start ?? words[nextWord - 1]?.end ?? at
      const end = word?.end ?? words[nextWord]?.start ?? start
      if (word) nextWord++
      for (const [column, key] of letters.entries()) {
        const time = mix(start, end, column / letters.length)
        length += key.length
        typed.push({ at: time, length })
        events.push({ at: time, key })
      }
    }
    return { at, text: parts.map((part) => part.text).join(''), typed, parts, words, indentation: 0 }
  })
}

export function sampleShot(shots, time, result) {
  const next = nextIndex(shots, time)
  const from = shots[next - 1]
  const to = shots[next]
  const progress = to ? smooth((time - from.at) / (to.at - from.at)) : 0
  for (const key of shotFields) result[key] = to ? mix(from[key], to[key], progress) : from[key]
  return result
}

export function sampleTyping(lines, time) {
  const line = nextIndex(lines, time) - 1
  if (line < 0) return { line, length: 0 }
  const { typed, indentation, words } = lines[line]
  const next = nextIndex(typed, time)
  const state = { line, length: next ? typed[next - 1].length : indentation }
  if (words) {
    const word = nextIndex(words, time, 'start') - 1
    state.word = word >= 0 && time < words[word].end ? word : -1
  }
  return state
}
