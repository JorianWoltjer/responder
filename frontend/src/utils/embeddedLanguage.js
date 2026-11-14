/**
 * Return Monaco's embedded language at a cursor position, including when the cursor itself is
 * on the outer-language token immediately following embedded content.
 */
export function embeddedLanguageAtPosition(model, position) {
  const outerLanguage = model.getLanguageId()
  const language = model.getLanguageIdAtPosition(position.lineNumber, position.column)
  if (language !== outerLanguage) return language
  if (position.column <= 1) return

  const precedingLanguage = model.getLanguageIdAtPosition(
    position.lineNumber,
    position.column - 1
  )
  return precedingLanguage !== outerLanguage ? precedingLanguage : undefined
}
