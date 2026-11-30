/**
 * Return Monaco's embedded language at a cursor position, including when the cursor itself is
 * on the outer-language token immediately following embedded content. A lazy tokenizer can be
 * provided for the brief period where a model's tokenization has not caught up with its content.
 */
export function embeddedLanguageAtPosition(model, position, tokenize) {
  const outerLanguage = model.getLanguageId()
  const language = model.getLanguageIdAtPosition(position.lineNumber, position.column)
  if (language !== outerLanguage) return language

  if (position.column > 1) {
    const precedingLanguage = model.getLanguageIdAtPosition(
      position.lineNumber,
      position.column - 1
    )
    if (precedingLanguage !== outerLanguage) return precedingLanguage
  }

  if (!tokenize) return
  const tokenLines = tokenize()
  const tokens = tokenLines[position.lineNumber - 1] ?? []
  const offset = Math.max(0, position.column - 1)
  let tokenLanguage = tokenLanguageAtOffset(tokens, offset)
  if (tokenLanguage === outerLanguage && offset > 0) {
    tokenLanguage = tokenLanguageAtOffset(tokens, offset - 1)
  }
  return tokenLanguage !== outerLanguage ? tokenLanguage : undefined
}

function tokenLanguageAtOffset(tokens, offset) {
  let language
  for (const token of tokens) {
    if (token.offset > offset) break
    language = token.language
  }
  return language
}
