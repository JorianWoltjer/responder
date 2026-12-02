import { emmetHTML } from 'emmet-monaco-es'
import { embeddedLanguageAtPosition } from './embeddedLanguage.js'
import { markupModelContextAt } from './markupContext.js'

export function withHtmlEmmetContext(monaco, provider) {
  return {
    ...provider,
    provideCompletionItems(model, position, ...args) {
      const embeddedLanguage = embeddedLanguageAtPosition(model, position, () =>
        monaco.editor.tokenize(model.getValue(), model.getLanguageId())
      )
      if (embeddedLanguage) return

      const markup = markupModelContextAt(model, position, { language: 'html' })
      if (markup.position !== 'text') return

      return provider.provideCompletionItems.call(provider, model, position, ...args)
    }
  }
}

export function registerHtmlEmmet(monaco, languages = ['html'], options) {
  const languagesFacade = Object.create(monaco.languages)
  languagesFacade.registerCompletionItemProvider = (language, provider) =>
    monaco.languages.registerCompletionItemProvider(
      language,
      withHtmlEmmetContext(monaco, provider)
    )

  const monacoFacade = Object.create(monaco)
  Object.defineProperty(monacoFacade, 'languages', { value: languagesFacade })
  return emmetHTML(monacoFacade, languages, options)
}
