import { emmetHTML } from 'emmet-monaco-es'
import { embeddedLanguageAtPosition } from './embeddedLanguage.js'

export function withoutEmbeddedLanguageCompletions(monaco, provider) {
  return {
    ...provider,
    provideCompletionItems(model, position, ...args) {
      const embeddedLanguage = embeddedLanguageAtPosition(model, position, () =>
        monaco.editor.tokenize(model.getValue(), model.getLanguageId())
      )
      if (embeddedLanguage) return
      return provider.provideCompletionItems.call(provider, model, position, ...args)
    }
  }
}

export function registerHtmlEmmet(monaco, languages = ['html'], options) {
  const languagesFacade = Object.create(monaco.languages)
  languagesFacade.registerCompletionItemProvider = (language, provider) =>
    monaco.languages.registerCompletionItemProvider(
      language,
      withoutEmbeddedLanguageCompletions(monaco, provider)
    )

  const monacoFacade = Object.create(monaco)
  Object.defineProperty(monacoFacade, 'languages', { value: languagesFacade })
  return emmetHTML(monacoFacade, languages, options)
}
