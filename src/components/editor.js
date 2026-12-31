import { characters } from '../engine/timeline.js'

const tokenPattern = /(\/\/.*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\x60(?:\\.|[^\x60\\])*\x60|\b\d+(?:\.\d+)?\b|[\p{ID_Start}_$][\p{ID_Continue}$]*|[^\s])/gu
const keywords = new Set('import from const let var async await if else return function new throw export'.split(' '))
const values = new Set(['true', 'false', 'null', 'undefined'])

function classify(token, nextText) {
  if (token.startsWith('//')) return 'comment'
  if (/^['"\x60]/.test(token)) return 'string'
  if (keywords.has(token)) return 'keyword'
  if (values.has(token) || /^\d/.test(token)) return 'value'
  if (/^[\p{ID_Start}_$]/u.test(token)) return /^\s*\(/.test(nextText) ? 'function' : 'name'
  return 'punctuation'
}

function tokenize(text, emphasis = []) {
  const pieces = []
  let end = 0
  for (const match of text.matchAll(tokenPattern)) {
    const word = match[0]
    const next = match.index + word.length
    if (match.index > end) pieces.push({ text: text.slice(end, match.index), start: end })
    const type = classify(word, text.slice(next))
    pieces.push({
      text: word,
      start: match.index,
      className: 'syntax-' + type + (emphasis.some((term) => word.includes(term)) ? ' emphasis' : ''),
    })
    end = next
  }
  if (end < text.length) pieces.push({ text: text.slice(end), start: end })
  return pieces
}

function makeSpans(pieces) {
  return pieces.map((piece) => {
    const node = document.createElement('span')
    if (piece.className) node.className = piece.className
    if (piece.word !== undefined) node.dataset.lyricWord = piece.word
    return { ...piece, node }
  })
}

export class CodeEditor {
  constructor(sheet, status) {
    this.sheet = sheet
    this.status = status
    this.cursor = document.createElement('span')
    this.cursor.className = 'code-cursor cursor'
    this.metric = document.createElement('span')
    this.metric.className = 'code-metric'
    this.metric.textContent = '00000000000000000000'
  }

  load(lines) {
    this.line = -2
    this.length = -1
    this.dirty = true
    this.frame = null
    this.highlight = null
    this.word = -1
    this.status.textContent = 'Ln 01'
    this.rows = (lines.length ? lines : [{ text: '' }]).map((line, index) => {
      const row = document.createElement('div')
      row.className = 'code-row'
      const length = characters(line.text).length
      row.toggleAttribute('data-single-line', length <= 42)
      const number = document.createElement('span')
      number.className = 'line-no'
      number.textContent = String(index + 1).padStart(2, '0')
      const content = document.createElement('span')
      content.className = 'line-text'
      const pieces = makeSpans(line.parts ?? tokenize(line.text, line.emphasis))
      content.append(...pieces.map((piece) => piece.node))
      row.append(number, content)
      return { row, content, pieces, length }
    })
    this.sheet.replaceChildren(this.metric, ...this.rows.map(({ row }) => row))
  }

  #reveal(index, length) {
    for (const { node, text, start } of this.rows[index].pieces) {
      const visible = text.slice(0, Math.max(0, length - start))
      if (node.textContent !== visible) node.textContent = visible
    }
  }

  readFrame(resized) {
    if (this.line === -2 || (!resized && !this.dirty)) return this.frame
    const { row, content, length } = this.rows[Math.max(0, this.line)]
    const advance = this.metric.offsetWidth / this.metric.textContent.length
    const start = content.offsetLeft
    const caretLeft = start + this.cursor.offsetLeft
    const caretWidth = this.cursor.offsetWidth
    const width = (length + 1) * advance
    this.frame = {
      start,
      end: caretLeft + caretWidth,
      cursorX: caretLeft + caretWidth / 2,
      cursorY: row.offsetTop + content.offsetTop + this.cursor.offsetTop + this.cursor.offsetHeight / 2,
      fitWidth: row.hasAttribute('data-single-line') ? width : Math.min(width, content.clientWidth + caretWidth),
      previousWidth: ((this.rows[this.line - 1]?.length ?? 0) + 1) * advance,
    }
    this.dirty = false
    return this.frame
  }

  draw({ line, length, word = -1 }) {
    const lineChanged = this.line !== line
    if (lineChanged || this.word !== word) {
      this.highlight?.classList.remove('emphasis')
      this.highlight = word < 0 ? null : this.rows[line].pieces.find((part) => part.word === word)?.node
      this.highlight?.classList.add('emphasis')
      this.word = word
    }
    if (!lineChanged && this.length === length) return false
    if (lineChanged) {
      for (let index = 0; index < this.rows.length; index++) {
        const { row } = this.rows[index]
        const focus = Math.max(0, line)
        const distance = focus - index
        row.dataset.focus = distance < 0 ? 'future' : Math.min(4, distance)
        if (index !== line) this.#reveal(index, index < line ? Infinity : 0)
      }
      this.rows[Math.max(0, line)].content.append(this.cursor)
      this.status.textContent = 'Ln ' + String(Math.max(0, line) + 1).padStart(2, '0')
    }
    if (line >= 0) this.#reveal(line, length)
    this.line = line
    this.length = length
    this.dirty = true
    return true
  }
}
