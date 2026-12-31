const styles = {
  call: { open: '"', join: '"("', close: '")' },
  property: { open: '{ ["', join: '"]: "', close: '" }' },
  operator: { open: '("', join: '") && ("', close: '")' },
  underscore: { open: '["', join: '"]["', close: '"]', separator: '_' },
}

export function lyricParts(phrase) {
  const style = Object.hasOwn(styles, phrase.style) ? styles[phrase.style] : null
  if (!style) throw new Error('Unknown lyric expression style.')
  const { words } = phrase
  const split = phrase.breakAt ?? (phrase.style === 'call' ? 1 : Math.ceil(words.length / 2))
  if (!Number.isInteger(split) || split < 1 || split > words.length) {
    throw new Error('A lyric expression break must follow a word in the phrase.')
  }
  const parts = []
  const multi = words.length > 1
  for (const [index, word] of words.entries()) {
    const separator = index === 0
      ? (multi ? style.open : '("')
      : index === split ? style.join : (style.separator ?? ' ')
    parts.push({ text: separator, className: 'syntax-punctuation' })
    parts.push({ text: word.text, word: index, className: 'syntax-string' })
  }
  parts.push({ text: multi ? style.close : '")', className: 'syntax-punctuation' })
  return parts
}
