import { clamp, nextIndex } from '../engine/timeline.js'

const rows = [
  [['\x60', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+'], ['Backspace', '⌫', 1.85]],
  [['Tab', 'tab', 1.40], ...'qwertyuiop'.split('').map(letter), ['[', '{'], [']', '}'], ['\\', '|', 1.45]],
  [['CapsLock', 'caps', 1.70], ...'asdfghjkl'.split('').map(letter), [';', ':'], ["'", '"'], ['Enter', 'return ↵', 2.15]],
  [['ShiftLeft', 'shift ⇧', 2.15], ...'zxcvbnm'.split('').map(letter), [',', '<'], ['.', '>'], ['/', '?'], ['ShiftRight', '⇧ shift', 2.70]],
  [['ControlLeft', 'ctrl', 1.25], ['Fn', 'fn', 1.15], ['AltLeft', 'alt', 1.25], ['MetaLeft', '⌘', 1.22], [' ', '', 6.34], ['MetaRight', '⌘', 1.22], ['AltRight', 'alt', 1.25], ['ArrowLeft', '←', 1.12], ['ArrowDown', '↓', 1.12], ['ArrowRight', '→', 0.93]],
]

function letter(char) {
  return [char, char.toUpperCase()]
}

export class VirtualKeyboard {
  constructor(element) {
    this.keys = new Map()
    this.aliases = new Map()
    this.active = new Set()
    const board = document.createElement('div')
    board.className = 'keyboard-bed'
    for (const keys of rows) {
      const row = document.createElement('div')
      row.className = 'key-row'
      for (const [code, label, width = 1] of keys) {
        const key = document.createElement('div')
        key.className = 'key'
        key.dataset.key = code
        key.style.setProperty('--units', width)
        const cap = document.createElement('span')
        cap.className = 'key-cap'
        if (code === ' ') key.classList.add('spacebar')
        if (code.length > 1) key.classList.add('modifier')
        const symbol = code.length === 1 && /[^a-z ]/.test(code)
        cap.textContent = symbol ? label + ' ' + code : label
        if (symbol) key.classList.add('symbol')
        key.append(cap)
        row.append(key)
        this.keys.set(code, key)
        if (code.length === 1 && label) this.aliases.set(label, code)
      }
      board.append(row)
    }
    element.append(board)
  }

  draw(events, time) {
    const lit = new Map()
    const flash = (key, age) => {
      if (key && !lit.has(key)) lit.set(key, clamp(1 - age / 0.19))
    }
    for (let index = nextIndex(events, time) - 1; index >= 0 && time - events[index].at < 0.19; index--) {
      const { at, key } = events[index]
      const age = time - at
      const alias = this.aliases.get(key)
      flash(this.keys.get(key) ?? this.keys.get(alias), age)
      if (alias) flash(this.keys.get('qazwsxedcrfvtgb12345'.includes(alias) ? 'ShiftRight' : 'ShiftLeft'), age)
    }
    for (const key of this.active) {
      if (!lit.has(key)) {
        key.style.removeProperty('--press')
        key.style.removeProperty('--key-glow')
      }
    }
    for (const [key, power] of lit) {
      key.style.setProperty('--key-glow', power.toFixed(3))
      key.style.setProperty('--press', clamp((power - 0.48) * 4).toFixed(3))
    }
    this.active = new Set(lit.keys())
  }
}
