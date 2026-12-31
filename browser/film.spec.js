import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const timeline = JSON.parse(readFileSync(new URL('../src/data/timeline.json', import.meta.url), 'utf8'))
const localSheetPath = new URL('../src/data/lyrics.local.json', import.meta.url)
const localSheet = existsSync(localSheetPath) ? JSON.parse(readFileSync(localSheetPath, 'utf8')) : null
const lyricFixture = {
  lyrics: [
    { style: 'call', words: [{ text: 'ink', start: 4.8, end: 5.1 }, { text: 'point', start: 5.2, end: 5.65 }] },
    { style: 'property', words: [{ text: 'range', start: 7.7, end: 8.1 }, { text: 'proof', start: 8.1, end: 8.55 }] },
    { style: 'operator', words: [{ text: 'center', start: 33.9, end: 34.55 }, { text: 'frame', start: 34.55, end: 35.45 }] },
  ],
}
const launch = (page) => page.getByRole('button', { name: /click or press any key/ })
const playhead = (page) => page.locator('#seek').evaluate((slider) => slider.valueAsNumber)
const pause = (page) => page.getByRole('button', { name: 'Pause', exact: true }).click()
const activeLine = (page) => page.locator('[data-focus="0"] .line-text')

async function importCueSheet(page, sheet) {
  await page.locator('#cue-file').setInputFiles({
    name: 'cue.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(sheet)),
  })
  // A missing soundtrack can replace the import notice with an audio error.
  await expect(page.locator('.code-row')).toHaveCount((sheet.lyrics ?? sheet.cues).length)
  await expect(launch(page)).toBeEnabled()
}

async function jump(page, time) {
  await page.locator('#seek').evaluate((slider, seconds) => {
    slider.value = seconds
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  }, time)
  // The second frame measures the newly displayed line after the seek.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

async function withoutLocalTrack(page) {
  await page.route('**/audio/fallingforyou.mp3', (route) => route.fulfill({ status: 404 }))
}

async function checkCaret(page) {
  const cursor = await page.locator('.code-cursor').boundingBox()
  const { width, height } = page.viewportSize()
  expect(cursor.x).toBeGreaterThanOrEqual(0)
  expect(cursor.x + cursor.width).toBeLessThanOrEqual(width)
  expect(cursor.y).toBeGreaterThan(height * 0.15)
  expect(cursor.y + cursor.height).toBeLessThan(height * 0.74)
}

for (const [width, height] of [[1920, 1080], [1440, 900], [390, 844]]) {
  test('captures all lyric and finale checkpoints at ' + width + '×' + height, async ({ page }) => {
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.goto('/?record=1', { waitUntil: 'domcontentloaded' })
    if (!localSheet) await importCueSheet(page, lyricFixture)
    await page.evaluate(() => document.fonts.ready)
    const destination = 'output/playwright/revision/' + width + 'x' + height + '/'
    const capture = (time) => page.screenshot({
      path: destination + String(time).padStart(2, '0') + 's.png',
      animations: 'disabled',
    })
    await expect(launch(page)).toBeVisible()
    await capture(0)
    await launch(page).click()
    await expect.poll(() => playhead(page)).toBeGreaterThan(0.13)
    await page.keyboard.press('Space')
    for (const time of [8, 13, 20, 27, 35, 44, 48, timeline.duration]) {
      await jump(page, time)
      await expect.poll(() => playhead(page)).toBe(time)
      if (time <= 35) {
        await checkCaret(page)
        const singleLine = await activeLine(page).evaluate((node) => {
          return !node.parentElement.hasAttribute('data-single-line') ||
            node.offsetHeight <= Number.parseFloat(getComputedStyle(node).lineHeight) + 1
        })
        expect(singleLine).toBe(true)
      }
      await capture(time)
    }
    const keyboard = page.locator('#keyboard')
    const { bottom, opacity } = await keyboard.evaluate((node) => ({
      bottom: node.getBoundingClientRect().bottom,
      opacity: Number(getComputedStyle(node.closest('.desk')).opacity),
    }))
    expect(bottom).toBeGreaterThan(height * 0.85)
    expect(opacity).toBeGreaterThan(0.4)
    await expect(page.locator('#question-cursor')).toBeVisible()
    await expect(page.getByRole('button', { name: 'y Yes' })).toBeVisible()
    await expect(page.getByRole('slider')).toBeHidden()
    expect(errors).toEqual([])
  })
}

test('runs silently, seeks in both directions, restarts and accepts both answers', async ({ page }) => {
  await withoutLocalTrack(page)
  await page.goto('/')
  await importCueSheet(page, lyricFixture)
  await page.keyboard.press('Enter')
  await expect.poll(() => playhead(page)).toBeGreaterThan(0.12)
  await pause(page)
  await expect(page.locator('#mute')).toBeDisabled()
  await jump(page, 4.82)
  await expect(activeLine(page).locator('.emphasis')).toHaveText(/^i/)
  expect(await page.locator('[data-key="i"]').evaluate((node) => +node.style.getPropertyValue('--key-glow'))).toBeGreaterThan(0)
  await jump(page, 35)
  await expect(activeLine(page)).toContainText('center')
  const layering = await page.evaluate(() => ({
    hearts: +getComputedStyle(document.getElementById('hearts')).zIndex,
    scene: +getComputedStyle(document.getElementById('scene')).zIndex,
    terminal: +getComputedStyle(document.getElementById('terminal')).zIndex,
  }))
  expect(layering.hearts).toBeGreaterThan(layering.scene)
  expect(layering.hearts).toBeLessThan(layering.terminal)
  await jump(page, 8)
  await expect(activeLine(page).locator('.emphasis')).toHaveText(/^rang/)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => playhead(page)).toBeGreaterThan(8.15)
  await page.getByRole('button', { name: 'Restart', exact: true }).click()
  await expect.poll(() => playhead(page)).toBeLessThan(1)
  await pause(page)
  await jump(page, timeline.duration)
  await page.keyboard.press('y')
  await expect(page.locator('#reply-text')).toHaveText('Then let’s leave the light on awhile.')
  await page.locator('#replay').click()
  await expect.poll(() => playhead(page)).toBeLessThan(1)
  await pause(page)
  await jump(page, timeline.duration)
  const no = page.getByRole('button', { name: 'n No' })
  const choices = await no.boundingBox()
  const transport = await page.locator('#transport').boundingBox()
  expect(choices.y + choices.height).toBeLessThan(transport.y)
  await no.click()
  await expect(page.locator('#reply-text')).toHaveText('Of course. I’m glad you were here.')
  await page.keyboard.press('r')
  await expect(page.getByRole('slider')).toBeHidden()
  await page.keyboard.press('r')
  await expect(page.getByRole('slider')).toBeVisible()
})

test('keeps the caret visible when a long imported line wraps in portrait', async ({ page }) => {
  await withoutLocalTrack(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launch(page).click()
  const text = "const note = 'There is still a little light under the door, and I can leave the window open until you get home.';"
  const sheet = { cues: [{ at: 5, duration: 4, text }] }
  await importCueSheet(page, sheet)
  await launch(page).click()
  await pause(page)
  for (const time of [6.4, 7.6, 9.1, 6.4]) {
    await jump(page, time)
    await checkCaret(page)
  }
})

function wav(seconds) {
  const rate = 8000
  const length = seconds * rate * 2
  const buffer = Buffer.alloc(length + 44)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(length + 36, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(rate, 24)
  buffer.writeUInt32LE(rate * 2, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(length, 40)
  return { name: 'timing-fixture.wav', mimeType: 'audio/wav', buffer }
}

async function observeAudio(page) {
  await page.addInitScript(() => {
    window.Audio = class extends Audio {
      constructor() {
        super()
        window.testAudio = this
      }
    }
  })
}

async function pickAudio(page, mode, file) {
  await page.getByLabel('Playback options', { exact: true }).click()
  const pending = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: mode }).click()
  await (await pending).setFiles(file)
}

async function checkAudioClock(page, offset) {
  await expect.poll(() => page.evaluate(() => testAudio.currentTime)).toBeGreaterThan(offset + 0.15)
  const alignment = await page.evaluate((start) => Math.abs(testAudio.currentTime - start - document.getElementById('seek').valueAsNumber), offset)
  expect(alignment).toBeLessThan(0.12)
}

test('validates and follows a full recording through pause, seeks and a held media clock', async ({ page }) => {
  await observeAudio(page)
  await withoutLocalTrack(page)
  await page.goto('/')
  await launch(page).click()
  await pickAudio(page, 'Open full recording…', wav(90))
  await expect(page.locator('#notice')).toContainText('Audio loaded')
  expect(await page.evaluate(() => testAudio.paused)).toBe(true)
  await launch(page).click()
  await checkAudioClock(page, 36.63)
  await page.getByRole('button', { name: 'Mute', exact: true }).click()
  expect(await page.evaluate(() => testAudio.muted)).toBe(true)
  await jump(page, 27)
  await expect.poll(() => page.evaluate(() => testAudio.currentTime)).toBeGreaterThan(63.6)
  await jump(page, 8)
  await expect.poll(() => page.evaluate(() => testAudio.currentTime)).toBeLessThan(45.2)
  await pause(page)
  const parked = await playhead(page)
  expect(await page.evaluate(() => testAudio.paused)).toBe(true)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => playhead(page)).toBeGreaterThan(parked + 0.1)
  // Hold the native clock while the experience remains in its playing state.
  await page.evaluate(() => testAudio.pause())
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const held = await playhead(page)
  await page.waitForTimeout(160)
  await expect.poll(() => playhead(page), { timeout: 1000 }).toBe(held)
  await page.getByRole('button', { name: 'Restart', exact: true }).click()
  await expect.poll(() => page.evaluate(() => testAudio.currentTime)).toBeLessThan(37.6)
  await jump(page, 47.6)
  await expect.poll(() => page.evaluate(() => testAudio.paused)).toBe(true)
  expect(await page.evaluate(() => testAudio.volume)).toBe(0)
})

test('rejects full-mode overflow and decodes a 48-second excerpt from zero', async ({ page }) => {
  await observeAudio(page)
  await withoutLocalTrack(page)
  await page.goto('/')
  await launch(page).click()
  await pickAudio(page, 'Open full recording…', wav(48))
  await expect(page.locator('#notice')).toContainText('Only 11.37s')
  await launch(page).click()
  await pickAudio(page, 'Open trimmed excerpt…', wav(48))
  await expect(page.locator('#notice')).toContainText('Audio loaded')
  await launch(page).click()
  await checkAudioClock(page, 0)
})

test('gives an actionable error for unreadable audio and an offset past end of file', async ({ page }) => {
  await withoutLocalTrack(page)
  await page.goto('/')
  await launch(page).click()
  await pickAudio(page, 'Open full recording…', wav(3))
  await expect(page.locator('#notice')).toContainText('audio start is outside the file')
  await launch(page).click()
  await pickAudio(page, 'Open trimmed excerpt…', {
    name: 'broken.wav', mimeType: 'audio/wav', buffer: Buffer.from('not an audio file'),
  })
  await expect(page.locator('#notice')).toContainText('Could not decode this audio file')
  await launch(page).click()
  await expect.poll(() => playhead(page)).toBeGreaterThan(0.15)
  await expect(page.locator('#mute')).toBeDisabled()
})

test('plays the supplied local MP3 while keeping the original soundtrack offset', async ({ page }) => {
  test.skip(!existsSync(new URL('../public/audio/fallingforyou.mp3', import.meta.url)), 'No local soundtrack in this checkout.')
  await observeAudio(page)
  await page.goto('/')
  await launch(page).click()
  await checkAudioClock(page, 36.63)
  await jump(page, 31.53)
  await expect.poll(() => page.evaluate(() => testAudio.currentTime)).toBeGreaterThan(68.14)
})

test('renders the actual lyric words in order and lights the first vocal key on cue', async ({ page }) => {
  test.skip(!localSheet, 'No local vocal cue sheet in this checkout.')
  await withoutLocalTrack(page)
  await page.goto('/')
  await launch(page).click()
  await pause(page)
  const first = localSheet.lyrics[0].words[0]
  await jump(page, Math.ceil(first.start * 100) / 100)
  await expect(activeLine(page).locator('[data-lyric-word="0"]')).toHaveClass(/emphasis/)
  const key = page.locator('[data-key=' + JSON.stringify(first.text[0].toLowerCase()) + ']')
  expect(await key.evaluate((node) => +node.style.getPropertyValue('--key-glow'))).toBeGreaterThan(0)
  await jump(page, timeline.finale.start)
  const displayed = await page.locator('.code-row').evaluateAll((rows) =>
    rows.map((row) => Array.from(row.querySelectorAll('[data-lyric-word]'), (word) => word.textContent)),
  )
  expect(displayed).toEqual(localSheet.lyrics.map(({ words }) => words.map(({ text }) => text)))
  for (const phrase of localSheet.lyrics) {
    for (const word of phrase.words) {
      expect(word.start + timeline.audio.offset).toBeCloseTo(word.recordingStart, 3)
      expect(word.end + timeline.audio.offset).toBeCloseTo(word.recordingEnd, 3)
    }
  }
})
