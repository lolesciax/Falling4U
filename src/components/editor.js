import { clamp, mix } from '../engine/timeline.js'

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

function spans(text, emphasis = []) {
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
  return pieces.map((piece) => {
    const node = document.createElement('span')
    if (piece.className) node.className = piece.className
    return { ...piece, node }
  })
}

export class CodeEditor {
  constructor(sheet, status) {
    this.sheet = sheet
    this.window = sheet.parentElement
    this.status = status
    this.cursor = document.createElement('span')
    this.cursor.className = 'code-cursor cursor'
  }

  load(lines) {
    this.line = -2
    this.length = -1
    this.vertical = 0
    this.target = 0
    this.track = 0
    this.status.textContent = 'Ln 01'
    const count = Math.max(12, lines.length + 3)
    this.rows = Array.from({ length: count }, (_, index) => {
      const row = document.createElement('div')
      row.className = 'code-row'
      const number = document.createElement('span')
      number.className = 'line-no'
      number.textContent = String(index + 1).padStart(2, '0')
      const content = document.createElement('span')
      content.className = 'line-text'
      const pieces = spans(lines[index]?.text ?? '', lines[index]?.emphasis)
      content.append(...pieces.map((piece) => piece.node))
      row.append(number, content)
      return { row, content, pieces }
    })
    this.sheet.replaceChildren(...this.rows.map(({ row }) => row))
  }

  #reveal(index, length) {
    for (const { node, text, start } of this.rows[index].pieces) {
      const visible = text.slice(0, Math.max(0, length - start))
      if (node.textContent !== visible) node.textContent = visible
    }
  }

  #measure() {
    const { row, content } = this.rows[Math.max(0, this.line)]
    const focus = row.offsetTop + this.cursor.offsetTop + this.cursor.offsetHeight / 2
    const middle = this.window.clientHeight * 0.39
    this.target = Math.min(0, middle - focus)
    this.track = clamp(this.cursor.offsetLeft / Math.max(1, content.clientWidth), 0, 1)
  }

  draw({ line, length }, blend, reset, resize) {
    const lineChanged = this.line !== line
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
    const needsLayout = lineChanged || this.length !== length || resize
    if (line >= 0 && (lineChanged || this.length !== length)) this.#reveal(line, length)
    this.line = line
    this.length = length
    if (needsLayout) this.#measure()
    this.vertical = reset ? this.target : mix(this.vertical, this.target, blend)
    this.sheet.style.setProperty('--scroll-y', this.vertical.toFixed(2) + 'px')
  }
}
