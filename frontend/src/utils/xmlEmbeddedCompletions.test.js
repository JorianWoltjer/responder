import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createXmlEmbeddedCompletionProvider,
  embeddedCompletionLanguage,
  maskTokenizedLines
} from './xmlEmbeddedCompletions.js'

test('masks non-target tokens without changing UTF-16 offsets', () => {
  const lines = ['<script>const smile = "😀";</script>', '<style>body { color: re }</style>']
  const scriptStart = lines[0].indexOf('const')
  const scriptEnd = lines[0].indexOf('</script>')
  const styleStart = lines[1].indexOf('body')
  const styleEnd = lines[1].indexOf('</style>')
  const tokens = [
    [
      { offset: 0, language: 'xml' },
      { offset: scriptStart, language: 'javascript' },
      { offset: scriptEnd, language: 'xml' }
    ],
    [
      { offset: 0, language: 'xml' },
      { offset: styleStart, language: 'css' },
      { offset: styleEnd, language: 'xml' }
    ]
  ]

  const javascript = maskTokenizedLines(lines, tokens, 'javascript')
  const css = maskTokenizedLines(lines, tokens, 'css')

  assert.equal(javascript[0].slice(scriptStart, scriptEnd), 'const smile = "😀";')
  assert.match(javascript[0].slice(0, scriptStart), /^ +$/)
  assert.equal(css[1].slice(styleStart, styleEnd), 'body { color: re }')
  assert.equal(javascript[0].length, lines[0].length)
  assert.equal(css[1].length, lines[1].length)
})

test('uses the preceding embedded token when the cursor is directly before a closing tag', () => {
  const model = {
    getLanguageId: () => 'xml',
    getLanguageIdAtPosition(_lineNumber, column) {
      return column === 19 ? 'javascript' : 'xml'
    }
  }

  assert.equal(
    embeddedCompletionLanguage(model, { lineNumber: 1, column: 20 }),
    'javascript'
  )
  assert.equal(embeddedCompletionLanguage(model, { lineNumber: 1, column: 1 }), undefined)
})

function completionHarness() {
  const text = '<svg><script>document.</script><style>body { col }</style></svg>'
  const scriptStart = text.indexOf('document.')
  const scriptEnd = text.indexOf('</script>')
  const styleStart = text.indexOf('body')
  const styleEnd = text.indexOf('</style>')
  const tokenLines = [
    [
      { offset: 0, language: 'xml' },
      { offset: scriptStart, language: 'javascript' },
      { offset: scriptEnd, language: 'xml' },
      { offset: styleStart, language: 'css' },
      { offset: styleEnd, language: 'xml' }
    ]
  ]
  const disposeListeners = []
  let language = 'xml'
  const source = {
    uri: 'inmemory://source/document.svg',
    getLanguageId: () => 'xml',
    getLanguageIdAtPosition: () => language,
    getVersionId: () => 1,
    getLinesContent: () => [text],
    getValue: () => text,
    getEOL: () => '\n',
    isDisposed: () => false,
    onWillDispose(listener) {
      disposeListeners.push(listener)
      return { dispose() {} }
    }
  }
  const shadowModels = []
  const monaco = {
    Uri: { parse: (value) => value },
    editor: {
      tokenize: () => tokenLines,
      createModel(value, modelLanguage, uri) {
        const model = {
          language: modelLanguage,
          uri,
          disposed: false,
          getValue: () => value,
          setValue(nextValue) {
            value = nextValue
          },
          dispose() {
            this.disposed = true
          }
        }
        shadowModels.push(model)
        return model
      }
    }
  }
  const calls = []
  const javascriptItem = { label: 'location' }
  const adapters = {
    javascript: {
      provideCompletionItems(model, position) {
        calls.push({ language: 'javascript', model, position })
        return { suggestions: [javascriptItem] }
      },
      resolveCompletionItem(item) {
        return { ...item, detail: 'Window.location' }
      }
    },
    css: {
      provideCompletionItems(model, position) {
        calls.push({ language: 'css', model, position })
        return { suggestions: [{ label: 'color' }] }
      }
    },
    dispose() {}
  }
  const provider = createXmlEmbeddedCompletionProvider(monaco, () => adapters)

  return {
    calls,
    disposeListeners,
    javascriptItem,
    provider,
    scriptStart,
    shadowModels,
    source,
    styleStart,
    setLanguage(value) {
      language = value
    }
  }
}

test('delegates XML completions using position-preserving JavaScript and CSS models', async () => {
  const harness = completionHarness()
  const token = { isCancellationRequested: false }

  harness.setLanguage('javascript')
  const javascript = await harness.provider.provideCompletionItems(
    harness.source,
    { lineNumber: 1, column: harness.scriptStart + 10 },
    {},
    token
  )
  assert.deepEqual(javascript.suggestions, [harness.javascriptItem])
  assert.equal(
    harness.calls[0].model.getValue().slice(harness.scriptStart, harness.scriptStart + 9),
    'document.'
  )
  assert.equal(harness.calls[0].model.language, 'javascript')
  assert.deepEqual(await harness.provider.resolveCompletionItem(harness.javascriptItem, token), {
    label: 'location',
    detail: 'Window.location'
  })

  harness.setLanguage('css')
  const css = await harness.provider.provideCompletionItems(
    harness.source,
    { lineNumber: 1, column: harness.styleStart + 11 },
    {},
    token
  )
  assert.equal(css.suggestions[0].label, 'color')
  assert.equal(harness.calls[1].model.getValue().slice(harness.styleStart, harness.styleStart + 12), 'body { col }')
  assert.equal(harness.calls[1].model.language, 'css')

  harness.setLanguage('xml')
  assert.equal(
    await harness.provider.provideCompletionItems(
      harness.source,
      { lineNumber: 1, column: 1 },
      {},
      token
    ),
    undefined
  )
  assert.equal(harness.calls.length, 2)
})

test('disposes virtual models with their source model', async () => {
  const harness = completionHarness()
  harness.setLanguage('javascript')
  await harness.provider.provideCompletionItems(
    harness.source,
    { lineNumber: 1, column: harness.scriptStart + 1 },
    {},
    { isCancellationRequested: false }
  )

  harness.disposeListeners[0]()
  assert.equal(harness.shadowModels[0].disposed, true)
})
