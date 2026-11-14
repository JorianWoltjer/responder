const EMBEDDED_STATES = new Set(['script', 'style'])

function entersEmbeddedState(rule) {
  const action = rule[1]
  if (!Array.isArray(action)) return false

  return action.some(
    (part) =>
      part &&
      typeof part === 'object' &&
      typeof part.next === 'string' &&
      EMBEDDED_STATES.has(part.next.replace(/^@/, ''))
  )
}

/**
 * Add Monaco's HTML script and style embedding to its XML tokenizer while retaining all of
 * Monaco's XML handling for the surrounding document.
 */
export function withHtmlEmbeddedLanguages(xmlLanguage, htmlLanguage) {
  const embeddedRootRules = htmlLanguage.tokenizer.root.filter(entersEmbeddedState)
  const embeddedStates = Object.fromEntries(
    Object.entries(htmlLanguage.tokenizer).filter(([state]) =>
      [...EMBEDDED_STATES].some((prefix) => state.startsWith(prefix))
    )
  )

  return {
    ...xmlLanguage,
    tokenizer: {
      ...xmlLanguage.tokenizer,
      ...embeddedStates,
      root: [...embeddedRootRules, ...xmlLanguage.tokenizer.root]
    }
  }
}

let registration

export function registerXmlEmbeddedLanguages(monaco) {
  if (!monaco || registration?.monaco === monaco) return
  registration?.disposable.dispose()

  const language = Promise.all([
    import('monaco-editor/languages/definitions/xml/xml.js'),
    import('monaco-editor/languages/definitions/html/html.js')
  ]).then(([xml, html]) => withHtmlEmbeddedLanguages(xml.language, html.language))

  registration = {
    monaco,
    disposable: monaco.languages.setMonarchTokensProvider('xml', language)
  }
}
