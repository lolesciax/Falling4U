import '@fontsource/jetbrains-mono/latin-400.css'
import './styles/base.css'
import './styles/scene.css'
import defaultTimeline from './data/timeline.json'
import defaultContent from './data/content.json'
import { characters, clamp, createFilm, random, sampleShot, sampleTyping, smooth } from './engine/timeline.js'
import { Playback } from './engine/playback.js'
import { Camera } from './engine/camera.js'
import { Hearts } from './engine/particles.js'
import { CodeEditor } from './components/editor.js'
import { VirtualKeyboard } from './components/keyboard.js'

const localCueSheet = import.meta.glob('./data/lyrics.local.json', { eager: true, import: 'default' })['./data/lyrics.local.json']
const get = (id) => document.getElementById(id)
const experience = get('experience')
const launch = get('launch')
const terminal = get('terminal')
const choices = get('choices')
const reply = get('reply')
const replay = get('replay')
const question = get('question')
const questionCursor = get('question-cursor')
const replyText = get('reply-text')
const replyCursor = get('reply-cursor')
const transport = get('transport')
const seek = get('seek')
const mute = get('mute')
const pause = get('pause')
const timeDisplay = get('time')
const settings = get('settings')
const notice = get('notice')
const narration = get('narration')
const fullscreen = get('fullscreen')
const recording = get('recording')
const editorStage = document.querySelector('.editor-stage')
const desk = document.querySelector('.desk')
const roomLight = document.querySelector('.room-light')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const editor = new CodeEditor(get('code'), get('line-status'))
const keyboard = new VirtualKeyboard(get('keyboard'))
const camera = new Camera(editorStage, desk, get('filename'))
const hearts = new Hearts(get('hearts'))
const playback = new Playback((state, message) => {
  if (state === 'error') showNotice(message, 8500, 'error')
  else if (state === 'loaded' && localAudio && !started) showNotice('Audio loaded. Run the film to start playback.')
  else if (state === 'playing') {
    notice.textContent = ''
    noticeUntil = 0
    requestRender()
  }
})
const shot = {}
const viewport = { width: 0, height: 0 }

let film
let questionLetters
let replyLetters = []
let localAudio = null
let requestedAudioMode = 'full'
let started = false
let answer = null
let answerAt = 0
let finishedAt = null
let frameId = 0
let previousFrame = 0
let controlsUntil = 0
let noticeUntil = 0
let resized = true
let reset = true
let scrubWasPlaying = false
let lastAnnounced = -1
let previousSecond = -1

function timecode(seconds) {
  const rounded = Math.floor(seconds)
  return Math.floor(rounded / 60) + ':' + String(rounded % 60).padStart(2, '0')
}

function requestRender() {
  if (!frameId) frameId = requestAnimationFrame(render)
}

function showNotice(message, duration = 4500, level = 'info') {
  notice.dataset.level = level
  notice.textContent = message
  noticeUntil = performance.now() + duration
  requestRender()
}

function showControls() {
  if (!started) return
  controlsUntil = performance.now() + 2700
  requestRender()
}

function setRecording(enabled) {
  experience.toggleAttribute('data-recording', enabled)
  recording.setAttribute('aria-pressed', String(enabled))
  if (enabled && transport.contains(document.activeElement)) document.activeElement.blur()
  if (!enabled) showControls()
}

function updateButton(button, label, icon) {
  if (button.getAttribute('aria-label') === label) return
  button.setAttribute('aria-label', label)
  button.title = label
  if (icon) button.firstElementChild.textContent = icon
}

function controls(time, now) {
  transport.hidden = !started
  experience.toggleAttribute('data-controls', started && now < controlsUntil)
  experience.toggleAttribute('data-paused', started && !playback.playing)
  const ended = time >= film.timeline.duration
  updateButton(pause, playback.playing ? 'Pause' : ended ? 'Replay film' : 'Play', playback.playing ? 'Ⅱ' : '▶')
  mute.disabled = !playback.ready
  updateButton(mute, playback.muted ? 'Unmute' : 'Mute', playback.muted ? '♪̸' : '♪')
  mute.title = playback.ready ? mute.getAttribute('aria-label') : 'No local audio loaded'
  seek.value = time
  if (previousSecond !== Math.floor(time)) {
    const elapsed = timecode(time)
    const duration = timecode(film.timeline.duration)
    timeDisplay.textContent = elapsed + ' / ' + duration
    seek.setAttribute('aria-valuetext', elapsed + ' of ' + duration)
    previousSecond = Math.floor(time)
  }
}

function clearAnswer() {
  answer = null
  answerAt = 0
  finishedAt = null
  lastAnnounced = -1
  narration.textContent = ''
}

function measure() {
  viewport.width = experience.clientWidth
  viewport.height = experience.clientHeight
  hearts.resize(viewport.width, viewport.height)
  resized = true
  reset = true
  requestRender()
}

function applyFilm(nextFilm) {
  film = nextFilm
  const { audio, duration } = film.timeline
  const audioPath = audio.file || (__HAS_LOCAL_SOUNDTRACK__ ? 'audio/fallingforyou.mp3' : null)
  const source = localAudio?.source ?? (audioPath ? new URL(import.meta.env.BASE_URL + audioPath, document.baseURI).href : null)
  playback.configure({ ...audio, mode: localAudio?.mode ?? audio.mode }, duration, source)
  editor.load(film.lines)
  hearts.load(film.timeline)
  questionLetters = characters(film.content.question)
  get('filename').textContent = film.content.filename
  get('instruction').textContent = film.content.instruction
  for (const node of document.querySelectorAll('.command-text')) node.textContent = film.content.command
  choices.setAttribute('aria-label', film.content.question)
  seek.max = duration
  previousSecond = -1
  started = false
  clearAnswer()
  reset = true
  launch.hidden = false
  launch.disabled = false
  requestRender()
}

function start() {
  started = true
  launch.disabled = true
  playback.play()
  if (!film.lines.length) showNotice('Open a timed lyric cue sheet in Playback options.')
  showControls()
}

function restart() {
  playback.pause()
  clearAnswer()
  playback.seek(0)
  reset = true
  start()
}

function togglePlayback() {
  if (playback.playing) playback.pause()
  else if (playback.time >= film.timeline.duration) restart()
  else playback.play()
  showControls()
}

function jump(time) {
  if (time < film.timeline.finale.choicesAt) clearAnswer()
  playback.seek(time)
  reset = true
  showControls()
}

function typeQuestion(time, now) {
  const { finale } = film.timeline
  terminal.hidden = !started || time < finale.start
  if (terminal.hidden) {
    choices.hidden = true
    return
  }
  const fraction = clamp((time - finale.questionStart) / finale.questionDuration)
  const visibleQuestion = questionLetters.slice(0, Math.floor(fraction * questionLetters.length)).join('')
  if (question.textContent !== visibleQuestion) question.textContent = visibleQuestion
  questionCursor.hidden = answer !== null
  const prompted = time >= finale.choicesAt
  if (prompted && choices.hidden && !answer) narration.textContent = film.content.question
  choices.hidden = !prompted || answer !== null
  reply.hidden = answer === null
  const replyCount = answer ? clamp(Math.ceil((now - answerAt) / 37), 0, replyLetters.length) : 0
  const complete = answer && replyCount === replyLetters.length
  if (answer) {
    const visibleReply = replyLetters.slice(0, replyCount).join('')
    if (replyText.textContent !== visibleReply) replyText.textContent = visibleReply
    if (complete && narration.textContent !== film.content[answer]) narration.textContent = film.content[answer]
  }
  replyCursor.hidden = Boolean(complete)
  replay.hidden = !complete
}

function choose(value) {
  if (choices.hidden || answer) return
  answer = value
  answerAt = performance.now()
  replyLetters = characters(film.content[value])
  terminal.tabIndex = -1
  terminal.focus({ preventScroll: true })
  requestRender()
}

function announceLine({ line, length }) {
  if (line < 0 || line === lastAnnounced) return
  const current = film.lines[line]
  if (length === current.text.length && current.text.trim()) {
    narration.textContent = current.words?.map(({ text }) => text).join(' ') ?? current.text.trim()
    lastAnnounced = line
  }
}

function render(now) {
  frameId = 0
  const framing = editor.readFrame(resized)
  resized = false
  const time = playback.now(now)
  const delta = Math.max(0, now - previousFrame)
  previousFrame = now
  const blend = 1 - Math.exp(-delta / 220)
  const reduced = reducedMotion.matches
  const introEnd = Math.min(3.3, film.lines[0]?.at ?? 3.3)
  const introHold = Math.min(0.25, introEnd * 0.2)
  const intro = !started ? 1 : introEnd ? 1 - smooth((time - introHold) / (introEnd - introHold)) : 0
  experience.style.setProperty('--launch', intro.toFixed(3))
  launch.hidden = intro === 0
  experience.dataset.state = !started ? 'intro' : time >= film.timeline.finale.start ? 'finale' : 'film'
  experience.toggleAttribute('data-reduced', reduced)

  const typing = sampleTyping(film.lines, time)
  const editorChanged = editor.draw(typing)
  sampleShot(film.timeline.shots, time, shot)
  if (!reset || !editorChanged) {
    camera.draw(shot, framing, reduced ? 1 : blend, reset, viewport, reduced)
    reset = false
  }
  keyboard.draw(film.events, time)
  const answerAge = answer ? Math.max(0, (now - answerAt) / 1000) : 0
  const warmth = answer === 'yes' ? smooth(answerAge / 1.8) * 0.12 : answer === 'no' ? -smooth(answerAge / 2.5) * 0.13 : 0
  editorStage.style.opacity = (shot.scene * (reduced ? 1 - shot.terminal : 1)).toFixed(3)
  desk.style.opacity = shot.keys.toFixed(3)
  roomLight.style.opacity = (clamp(shot.light + warmth) * 0.65).toFixed(3)
  editor.sheet.style.setProperty('--fringe', reduced ? 0 : shot.fringe.toFixed(1))
  terminal.style.opacity = shot.terminal.toFixed(3)

  if (time >= film.timeline.duration && finishedAt === null) finishedAt = now
  if (time < film.timeline.duration) finishedAt = null
  const tail = finishedAt === null ? 0 : Math.max(0, (now - finishedAt) / 1000)
  hearts.draw(time + tail, answer === 'yes' ? answerAge : -1, reduced)
  if (time < film.timeline.finale.start) announceLine(typing)
  typeQuestion(time, now)
  controls(time, now)
  if (noticeUntil && now >= noticeUntil) {
    notice.textContent = ''
    noticeUntil = 0
  }
  if (editorChanged || playback.playing || (finishedAt !== null && tail < 18) ||
      (answer && answerAge < (reduced ? 5 : 9)) || now < controlsUntil || now < noticeUntil) requestRender()
}

launch.addEventListener('click', start)
pause.addEventListener('click', togglePlayback)
get('restart').addEventListener('click', restart)
replay.addEventListener('click', restart)
choices.addEventListener('click', (event) => {
  const button = event.target.closest('[data-answer]')
  if (button) choose(button.dataset.answer)
})
mute.addEventListener('click', () => {
  playback.muted = !playback.muted
  showControls()
})
seek.addEventListener('input', () => jump(seek.valueAsNumber))
seek.addEventListener('pointerdown', () => {
  scrubWasPlaying = playback.playing
  playback.pause()
})
for (const event of ['pointerup', 'pointercancel']) {
  window.addEventListener(event, () => {
    if (scrubWasPlaying) playback.play()
    scrubWasPlaying = false
    requestRender()
  })
}
seek.addEventListener('keydown', (event) => {
  const direction = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]
  if (!direction) return
  event.preventDefault()
  jump(seek.valueAsNumber + direction * 2)
})

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (experience.requestFullscreen) await experience.requestFullscreen()
    else showNotice('Fullscreen is unavailable in this browser.')
  } catch {
    showNotice('Fullscreen is unavailable in this browser.')
  }
  showControls()
}
fullscreen.addEventListener('click', toggleFullscreen)
document.addEventListener('fullscreenchange', () => {
  updateButton(fullscreen, document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen')
})
recording.addEventListener('click', () => {
  settings.open = false
  setRecording(true)
})

for (const [button, input, mode] of [
  ['load-audio', 'audio-file', 'full'],
  ['load-excerpt', 'audio-file', 'excerpt'],
  ['load-cues', 'cue-file'],
]) {
  get(button).addEventListener('click', () => {
    if (mode) requestedAudioMode = mode
    get(input).click()
    settings.open = false
    playback.pause()
    showControls()
  })
}
get('audio-file').addEventListener('change', (event) => {
  const file = event.target.files[0]
  if (!file) return
  const oldSource = localAudio
  localAudio = { source: URL.createObjectURL(file), mode: requestedAudioMode }
  applyFilm(film)
  if (oldSource) URL.revokeObjectURL(oldSource.source)
  event.target.value = ''
  showNotice('Checking audio duration and format…')
  launch.focus()
})
get('cue-file').addEventListener('change', async (event) => {
  const file = event.target.files[0]
  if (!file) return
  try {
    if (file.size > 800_000) throw new Error('Choose a cue sheet under 800 KB.')
    applyFilm(createFilm(defaultTimeline, defaultContent, JSON.parse(await file.text())))
    showNotice('Cue sheet ready. Run the film to play it.')
    launch.focus()
  } catch (error) {
    showNotice(error instanceof SyntaxError ? 'The cue sheet is not valid JSON.' : error.message)
  } finally {
    event.target.value = ''
  }
})

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || ['Tab', 'Escape', 'Shift', 'Control', 'Meta', 'Alt'].includes(event.key)) return
  const key = event.key.toLowerCase()
  if (!started) {
    event.preventDefault()
    start()
    return
  }
  if (key === 'r') {
    settings.open = false
    setRecording(!experience.hasAttribute('data-recording'))
  } else if (key === 'f') {
    toggleFullscreen()
  } else if (!choices.hidden && key === 'y') {
    choose('yes')
  } else if (!choices.hidden && (key === 'n' || (key === 'enter' && !document.activeElement.closest('button, input, summary')))) {
    choose('no')
  } else if (key === ' ' && !document.activeElement.closest('button, input, summary')) {
    event.preventDefault()
    togglePlayback()
  }
  showControls()
})
experience.addEventListener('pointermove', showControls, { passive: true })
experience.addEventListener('pointerdown', showControls, { passive: true })
reducedMotion.addEventListener('change', () => {
  reset = true
  requestRender()
})
new ResizeObserver(measure).observe(experience)
document.fonts.ready.then(() => {
  resized = true
  reset = true
  requestRender()
})

// Generate one small, repeatable texture and animate its position in CSS.
const texture = document.createElement('canvas')
texture.width = texture.height = 128
const textureContext = texture.getContext('2d')
const noise = textureContext.createImageData(128, 128)
const noiseValue = random(4194)
for (let pixel = 0; pixel < noise.data.length; pixel += 4) {
  const gray = Math.round(noiseValue() * 112)
  noise.data.set([gray, gray, gray, 255], pixel)
}
textureContext.putImageData(noise, 0, 0)
experience.style.setProperty('--grain-image', 'url("' + texture.toDataURL() + '")')

setRecording(new URLSearchParams(location.search).get('record') === '1')
applyFilm(createFilm(defaultTimeline, defaultContent, localCueSheet))
measure()
