import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createFilm, sampleShot, sampleTyping } from '../src/engine/timeline.js'

const timeline = JSON.parse(readFileSync(new URL('../src/data/timeline.json', import.meta.url), 'utf8'))
const content = JSON.parse(readFileSync(new URL('../src/data/content.json', import.meta.url), 'utf8'))

test('legacy cue imports remain deterministic and finish inside each cue', () => {
  const demo = { cues: [{ at: 5, duration: 2, text: 'const example = "a fixture";' }, { at: 9, duration: 1, text: 'end();' }] }
  const film = createFilm(timeline, content, demo)
  assert.deepEqual(film.events, createFilm(timeline, content, demo).events)
  assert.deepEqual(sampleTyping(film.lines, 3), { line: -1, length: 0 })
  assert.equal(film.events.filter(({ key }) => key === 'Enter').length, film.lines.length - 1)
  for (const [index, line] of film.lines.entries()) {
    assert.equal(sampleTyping(film.lines, line.at).length, line.indentation)
    assert.deepEqual(sampleTyping(film.lines, line.at + line.duration), { line: index, length: line.text.length })
  }
  assert.ok(film.events.every(({ at }, index) => !index || at >= film.events[index - 1].at))
  const delays = film.lines[0].typed.slice(1).map(({ at }, index) => at - film.lines[0].typed[index].at)
  assert.ok(new Set(delays.map((delay) => Math.round(delay * 1000))).size > 8)
})

test('lyric styling preserves word order and reveals each word on its own vocal interval', () => {
  const words = [
    { text: 'Alpha', start: 5, end: 5.4 },
    { text: "isn't", start: 5.6, end: 5.9 },
    { text: 'Beta', start: 6, end: 6.8 },
  ]
  const film = createFilm(timeline, content, { lyrics: [{ style: 'property', breakAt: 2, words }] })
  const [line] = film.lines
  assert.equal(line.text, '{ ["Alpha isn\'t"]: "Beta" }')
  assert.deepEqual(line.parts.filter(({ word }) => word !== undefined).map(({ text }) => text), words.map(({ text }) => text))
  assert.equal(sampleTyping(film.lines, 4.99).word, -1)
  assert.equal(line.text.slice(0, sampleTyping(film.lines, 5).length), '{ ["A')
  assert.equal(sampleTyping(film.lines, 5.45).word, -1)
  assert.equal(sampleTyping(film.lines, 5.6).word, 1)
  assert.equal(sampleTyping(film.lines, 6).word, 2)
  assert.equal(sampleTyping(film.lines, 6.8).length, line.text.length)
  for (const word of words) {
    assert.ok(film.events.some(({ at, key }) => at === word.start && key === word.text[0]))
  }
  assert.ok(film.events.every(({ at }, index) => !index || at >= film.events[index - 1].at))
})

test('missing lyric data stays empty and malformed vocal timings are rejected', () => {
  assert.deepEqual(createFilm(timeline, content).lines, [])
  const timed = (start, end) => ({ text: 'fixture', start, end })
  for (const words of [[timed(3, 4), timed(3.9, 5)], [timed(47.9, 48.1)], [timed(2, 2)]]) {
    assert.throws(() => createFilm(timeline, content, {
      lyrics: [{ style: 'call', words }],
    }), /excerpt-relative timings/)
  }
})

test('imported cues keep indentation and Unicode graphemes intact', () => {
  const film = createFilm(timeline, content, {
    cues: [{ at: 5, duration: 2, text: '  e\u0301 🩷' }],
    content: { no: 'Take care.' },
    timeline: { audio: { offset: 12 } },
  })
  assert.equal(film.content.no, 'Take care.')
  assert.equal(film.timeline.audio.offset, 12)
  assert.equal(film.timeline.audio.duration, 48)
  assert.deepEqual(film.events.map(({ key }) => key), ['e\u0301', ' ', '🩷'])
  assert.equal(sampleTyping(film.lines, 7).length, '  e\u0301 🩷'.length)
})

test('overlapping cues, outside audio paths, and unusable finale timings are rejected', () => {
  assert.throws(() => createFilm(timeline, content, {
    cues: [{ at: 5, duration: 2, text: 'one' }, { at: 6, duration: 2, text: 'two' }],
  }), /typing cue 2/)
  assert.throws(() => createFilm(timeline, content, { timeline: { audio: { file: 'https://example.com/song.mp3' } } }), /public\/audio/)
  assert.throws(() => createFilm(timeline, content, { timeline: { finale: { choicesAt: 44 } } }), /finale timings/)
})

test('camera interpolation hits the cues and is reversible when seeking', () => {
  const frame = {}
  const atStart = sampleShot(timeline.shots, 0, frame)
  assert.equal(atStart.scene, 0)
  const midpoint = (timeline.shots[3].at + timeline.shots[4].at) / 2
  const zoom = (timeline.shots[3].zoom + timeline.shots[4].zoom) / 2
  const mid = sampleShot(timeline.shots, midpoint, frame)
  assert.ok(Math.abs(mid.zoom - zoom) < Number.EPSILON * 2)
  assert.equal(sampleShot(timeline.shots, timeline.duration, frame).terminal, 1)
  assert.ok(Math.abs(sampleShot(timeline.shots, midpoint, frame).zoom - zoom) < Number.EPSILON * 2)
})

test('the soundtrack segment and bass reveal stay aligned', () => {
  const film = createFilm(timeline, content)
  const [climax] = film.timeline.heartBursts
  assert.equal(film.timeline.audio.offset, 36.63)
  assert.equal(film.timeline.audio.offset + film.timeline.audio.duration, 84.63)
  assert.equal(film.timeline.audio.offset + climax.at, 68.14)
  assert.equal(film.timeline.finale.start, film.timeline.audio.duration)
  assert.throws(() => createFilm(timeline, content, { timeline: { heartBursts: [{ at: timeline.duration + 1, count: 5 }] } }), /heart burst/)
})
