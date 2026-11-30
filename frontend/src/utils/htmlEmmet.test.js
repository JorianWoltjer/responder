import assert from 'node:assert/strict'
import test from 'node:test'
import { withoutEmbeddedLanguageCompletions } from './htmlEmmet.js'

function harness(modelLanguage = 'html') {
  let calls = 0
  const model = {
    getLanguageId: () => 'html',
    getLanguageIdAtPosition: () => modelLanguage,
    getValue: () => '<script>div</script>'
  }
  const monaco = {
    editor: {
      tokenize: () => [
        [
          { offset: 0, language: 'html' },
          { offset: 8, language: 'javascript' },
          { offset: 11, language: 'html' }
        ]
      ]
    }
  }
  const provider = withoutEmbeddedLanguageCompletions(monaco, {
    triggerCharacters: ['.'],
    provideCompletionItems() {
      calls++
      return { suggestions: [{ label: 'div' }] }
    }
  })

  return { model, provider, calls: () => calls }
}

test('suppresses HTML Emmet in embedded JavaScript', () => {
  const { model, provider, calls } = harness('javascript')
  assert.equal(provider.provideCompletionItems(model, { lineNumber: 1, column: 11 }), undefined)
  assert.equal(calls(), 0)
})

test('uses synchronous tokenization when embedded model tokens are stale', () => {
  const { model, provider, calls } = harness()
  assert.equal(provider.provideCompletionItems(model, { lineNumber: 1, column: 11 }), undefined)
  assert.equal(calls(), 0)
})

test('keeps HTML Emmet in outer markup', () => {
  const { model, provider, calls } = harness()
  const result = provider.provideCompletionItems(model, { lineNumber: 1, column: 3 })
  assert.equal(result.suggestions[0].label, 'div')
  assert.equal(provider.triggerCharacters[0], '.')
  assert.equal(calls(), 1)
})
