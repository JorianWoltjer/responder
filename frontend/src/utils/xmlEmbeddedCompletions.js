import { embeddedLanguageAtPosition } from './embeddedLanguage.js'

const COMPLETION_LANGUAGES = new Set(['javascript', 'css'])
const EXTENSIONS = { javascript: 'js', css: 'css' }

/**
 * Keep only tokens for one embedded language while preserving every line and UTF-16 offset.
 * Monaco completion ranges from the resulting model can therefore be used in the XML model.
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

export function embeddedCompletionLanguage(model, position) {
  const language = embeddedLanguageAtPosition(model, position)
  return COMPLETION_LANGUAGES.has(language) ? language : undefined
}

async function loadMonacoCompletionAdapters(monaco) {
  const [{ SuggestAdapter }, { CompletionAdapter }, { WorkerManager }] = await Promise.all([
    import('monaco-editor/languages/features/typescript/languageFeatures.js'),
    import('monaco-editor/languages/features/common/lspLanguageFeatures.js'),
    import('monaco-editor/languages/features/css/workerManager.js')
  ])

  const javascript = new SuggestAdapter(async (...resources) => {
    const getWorker = await monaco.typescript.getJavaScriptWorker()
    return getWorker(...resources)
  })
  const cssWorker = new WorkerManager(monaco.css.cssDefaults)
  const css = new CompletionAdapter(
    (...resources) => cssWorker.getLanguageServiceWorker(...resources),
    ['/', '-', ':']
  )

  return {
    javascript,
    css,
    dispose() {
      cssWorker.dispose()
    }
  }
}

export function createXmlEmbeddedCompletionProvider(
  monaco,
  loadAdapters = () => loadMonacoCompletionAdapters(monaco)
) {
  const recordsBySource = new WeakMap()
  const records = new Set()
  const adaptersByItem = new WeakMap()
  let nextModelId = 1
  let adaptersPromise
  let disposed = false

  function adapters() {
    adaptersPromise ??= Promise.resolve(loadAdapters())
    return adaptersPromise
  }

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

  function embeddedModel(source, language) {
    const record = recordFor(source)
    let document = record.documents.get(language)
    const version = source.getVersionId()

    if (!document) {
      const extension = EXTENSIONS[language]
      const uri = monaco.Uri.parse(
        `inmemory://xml-embedded/${nextModelId++}/document.${extension}`
      )
      document = { model: monaco.editor.createModel('', language, uri), version: -1 }
      record.documents.set(language, document)
    }

    if (document.version !== version) {
      const lines = source.getLinesContent()
      const tokens = monaco.editor.tokenize(source.getValue(), 'xml')
      const value = maskTokenizedLines(lines, tokens, language).join(source.getEOL())
      if (document.model.getValue() !== value) document.model.setValue(value)
      document.version = version
    }

    return document.model
  }

  return {
    triggerCharacters: ['.', '/', '-', ':'],

    async provideCompletionItems(model, position, context, token) {
      const language = embeddedCompletionLanguage(model, position)
      if (!language || disposed) return

      const completionAdapters = await adapters()
      if (disposed || token.isCancellationRequested || model.isDisposed()) return

      const adapter = completionAdapters[language]
      const result = await adapter.provideCompletionItems(
        embeddedModel(model, language),
        position,
        context,
        token
      )
      result?.suggestions.forEach((item) => adaptersByItem.set(item, adapter))
      return result
    },

    resolveCompletionItem(item, token) {
      const adapter = adaptersByItem.get(item)
      return adapter?.resolveCompletionItem?.(item, token) ?? item
    },

    dispose() {
      if (disposed) return
      disposed = true
      for (const record of [...records]) disposeRecord(record)
      adaptersPromise?.then((completionAdapters) => completionAdapters.dispose?.())
    }
  }
}

let registration

export function registerXmlEmbeddedCompletions(monaco) {
  if (!monaco || registration?.monaco === monaco) return
  registration?.provider.dispose()
  registration?.disposable.dispose()

  const provider = createXmlEmbeddedCompletionProvider(monaco)
  registration = {
    monaco,
    provider,
    disposable: monaco.languages.registerCompletionItemProvider('xml', provider)
  }
}
