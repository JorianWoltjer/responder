const EXTENSIONS = { javascript: 'js', css: 'css' }

/**
 * Keep only tokens for one embedded language while preserving every line and UTF-16 offset.
 * Language-service ranges from the resulting model can therefore be used in the source model.
 */
export function maskTokenizedLines(lines, tokenLines, language) {
  return lines.map((line, lineIndex) => {
    const tokens = tokenLines[lineIndex] ?? []
    let masked = ''

    for (let index = 0; index < tokens.length; index++) {
      const start = tokens[index].offset
      const end = tokens[index + 1]?.offset ?? line.length
      if (start > masked.length) masked += ' '.repeat(start - masked.length)
      masked +=
        tokens[index].language === language
          ? line.slice(start, end)
          : ' '.repeat(Math.max(0, end - start))
    }

    return masked + ' '.repeat(Math.max(0, line.length - masked.length))
  })
}

export function createEmbeddedModelManager(monaco, uriPrefix = 'markup-embedded') {
  const recordsBySource = new WeakMap()
  const records = new Set()
  let nextModelId = 1

  function disposeRecord(record) {
    if (!records.delete(record)) return
    record.listener?.dispose()
    record.documents.forEach(({ model }) => model.dispose())
    record.documents.clear()
  }

  function recordFor(source) {
    let record = recordsBySource.get(source)
    if (record) return record

    record = { documents: new Map(), listener: undefined }
    record.listener = source.onWillDispose?.(() => {
      recordsBySource.delete(source)
      disposeRecord(record)
    })
    recordsBySource.set(source, record)
    records.add(record)
    return record
  }

  function get(source, language) {
    const record = recordFor(source)
    let document = record.documents.get(language)
    const version = source.getVersionId()

    if (!document) {
      const extension = EXTENSIONS[language] ?? language
      let uri
      do {
        uri = monaco.Uri.parse(`inmemory://${uriPrefix}/${nextModelId++}/document.${extension}`)
      } while (monaco.editor.getModel?.(uri))
      document = { model: monaco.editor.createModel('', language, uri), version: -1 }
      record.documents.set(language, document)
    }

    if (document.version !== version) {
      const lines = source.getLinesContent()
      const tokens = monaco.editor.tokenize(source.getValue(), source.getLanguageId())
      const value = maskTokenizedLines(lines, tokens, language).join(source.getEOL())
      if (document.model.getValue() !== value) document.model.setValue(value)
      document.version = version
    }

    return document.model
  }

  return {
    get,
    dispose() {
      for (const record of [...records]) disposeRecord(record)
    }
  }
}
