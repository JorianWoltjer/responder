import assert from 'node:assert/strict'
import test from 'node:test'
import { withHtmlEmmetContext } from './htmlEmmet.js'

const SCRIPT_TOKENS = [
  { offset: 0, language: 'html' },
  { offset: 8, language: 'javascript' },
  { offset: 11, language: 'html' }
]

function harness({
  modelLanguage = 'html',
  source = '<script>div</script>',
  tokens = SCRIPT_TOKENS
} = {}) {
  let calls = 0
  const model = {
    getLanguageId: () => 'html',
    getLanguageIdAtPosition: () => modelLanguage,
    getValue: () => source,
    getVersionId: () => 1,
    getOffsetAt: (position) => position.column - 1
  }
  const monaco = {
    editor: {
      tokenize: () => [tokens]
    }
  }
  const provider = withHtmlEmmetContext(monaco, {
    triggerCharacters: ['.'],
    provideCompletionItems() {
      calls++
      return { suggestions: [{ label: 'div' }] }
    }
  })

  return { model, provider, calls: () => calls }
}

test('suppresses HTML Emmet in embedded JavaScript', () => {
  const { model, provider, calls } = harness({ modelLanguage: 'javascript' })
  assert.equal(provider.provideCompletionItems(model, { lineNumber: 1, column: 11 }), undefined)
  assert.equal(calls(), 0)
})

test('uses synchronous tokenization when embedded model tokens are stale', () => {
  const { model, provider, calls } = harness()
  assert.equal(provider.provideCompletionItems(model, { lineNumber: 1, column: 11 }), undefined)
  assert.equal(calls(), 0)
})

test('suppresses HTML Emmet outside text content', () => {
  const sources = [
    '<di',
    '<div sty',
    '<div style="col',
    '<div></di',
    '<!-- comment',
    '<![CDATA[data',
    '<!DOCTYPE html'
  ]

  for (const source of sources) {
    const { model, provider, calls } = harness({
      source,
      tokens: [{ offset: 0, language: 'html' }]
    })
    assert.equal(
      provider.provideCompletionItems(model, { lineNumber: 1, column: source.length + 1 }),
      undefined,
      source
    )
    assert.equal(calls(), 0, source)
  }
})

test('keeps HTML Emmet in text content', () => {
  const source = '<p>di'
  const { model, provider, calls } = harness({
    source,
    tokens: [{ offset: 0, language: 'html' }]
  })
  const result = provider.provideCompletionItems(model, {
    lineNumber: 1,
    column: source.length + 1
  })
  assert.equal(result.suggestions[0].label, 'div')
  assert.equal(provider.triggerCharacters[0], '.')
  assert.equal(calls(), 1)
})
