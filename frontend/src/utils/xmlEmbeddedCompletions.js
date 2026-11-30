import { embeddedLanguageAtPosition } from './embeddedLanguage.js'
import { createEmbeddedModelManager } from './embeddedModels.js'

export { maskTokenizedLines } from './embeddedModels.js'

const COMPLETION_LANGUAGES = new Set(['javascript', 'css'])

export function embeddedCompletionLanguage(model, position, tokenize) {
  const language = embeddedLanguageAtPosition(model, position, tokenize)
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
  const embeddedModels = createEmbeddedModelManager(monaco, 'xml-embedded-completions')
  const adaptersByItem = new WeakMap()
  let adaptersPromise
  let disposed = false

  function adapters() {
    adaptersPromise ??= Promise.resolve(loadAdapters())
    return adaptersPromise
  }

  return {
    triggerCharacters: ['.', '/', '-', ':'],

    async provideCompletionItems(model, position, context, token) {
      const language = embeddedCompletionLanguage(model, position, () =>
        monaco.editor.tokenize(model.getValue(), model.getLanguageId())
      )
      if (!language || disposed) return

      const completionAdapters = await adapters()
      if (disposed || token.isCancellationRequested || model.isDisposed()) return

      const adapter = completionAdapters[language]
      const result = await adapter.provideCompletionItems(
        embeddedModels.get(model, language),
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
      embeddedModels.dispose()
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
