import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createEmbeddedScriptRenameProvider,
  embeddedRenameLanguage
} from './embeddedScriptRename.js'

function renameHarness() {
  const text = '<script>const value = 1; console.log(value)</script><p>value</p>'
  const scriptStart = text.indexOf('const')
  const scriptEnd = text.indexOf('</script>')
  const tokenLines = [
    [
      { offset: 0, language: 'html' },
      { offset: scriptStart, language: 'javascript' },
      { offset: scriptEnd, language: 'html' }
    ]
  ]
  const disposeListeners = []
  let language = 'javascript'
  const sourceUri = { toString: () => 'inmemory://source/document.html' }
  const source = {
    uri: sourceUri,
    getLanguageId: () => 'html',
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
    Uri: { parse: (value) => ({ toString: () => value }) },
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
  const externalUri = { toString: () => 'inmemory://external/file.js' }
  const adapter = {
    provideRenameEdits(model, position, newName) {
      calls.push({ model, position, newName })
      return {
        edits: [
          { resource: model.uri, textEdit: { range: {}, text: newName } },
          { resource: externalUri, textEdit: { range: {}, text: newName } }
        ]
      }
    }
  }
  let adapterLoads = 0
  const provider = createEmbeddedScriptRenameProvider(monaco, () => {
    adapterLoads++
    return adapter
  })

  return {
    calls,
    disposeListeners,
    externalUri,
    get adapterLoads() {
      return adapterLoads
    },
    provider,
    scriptStart,
    shadowModels,
    source,
    sourceUri,
    setLanguage(value) {
      language = value
    }
  }
}

test('uses the embedded JavaScript language at and immediately after the cursor', () => {
  const model = {
    getLanguageId: () => 'html',
    getLanguageIdAtPosition(_lineNumber, column) {
      return column === 10 ? 'javascript' : 'html'
    }
  }

  assert.equal(embeddedRenameLanguage(model, { lineNumber: 1, column: 10 }), 'javascript')
  assert.equal(embeddedRenameLanguage(model, { lineNumber: 1, column: 11 }), 'javascript')
  assert.equal(embeddedRenameLanguage(model, { lineNumber: 1, column: 1 }), undefined)
})

test('falls back to synchronous tokenization while the model tokens are stale', () => {
  const model = {
    getLanguageId: () => 'xml',
    getLanguageIdAtPosition: () => 'xml'
  }
  const tokens = [
    [
      { offset: 0, language: 'xml' },
      { offset: 8, language: 'javascript' },
      { offset: 20, language: 'xml' }
    ]
  ]

  assert.equal(
    embeddedRenameLanguage(model, { lineNumber: 1, column: 10 }, () => tokens),
    'javascript'
  )
  assert.equal(
    embeddedRenameLanguage(model, { lineNumber: 1, column: 2 }, () => tokens),
    undefined
  )
})

test('renames through a position-preserving JavaScript model and maps edits to the source', async () => {
  const harness = renameHarness()
  const position = { lineNumber: 1, column: harness.scriptStart + 8 }
  const result = await harness.provider.provideRenameEdits(
    harness.source,
    position,
    'renamed',
    { isCancellationRequested: false }
  )

  assert.equal(harness.calls.length, 1)
  assert.equal(harness.calls[0].model.language, 'javascript')
  assert.equal(
    harness.calls[0].model.getValue().slice(harness.scriptStart, harness.scriptStart + 16),
    'const value = 1;'
  )
  assert.match(harness.calls[0].model.getValue().slice(0, harness.scriptStart), /^ +$/)
  assert.deepEqual(harness.calls[0].position, position)
  assert.equal(harness.calls[0].newName, 'renamed')
  assert.equal(result.edits[0].resource, harness.sourceUri)
  assert.equal(result.edits.length, 1)
})

test('does not intercept rename outside embedded JavaScript', async () => {
  const harness = renameHarness()
  harness.setLanguage('html')

  const result = await harness.provider.provideRenameEdits(
    harness.source,
    { lineNumber: 1, column: 2 },
    'renamed',
    { isCancellationRequested: false }
  )

  assert.equal(result, undefined)
  assert.equal(harness.adapterLoads, 0)
})

test('disposes rename shadow models with their source model', async () => {
  const harness = renameHarness()
  await harness.provider.provideRenameEdits(
    harness.source,
    { lineNumber: 1, column: harness.scriptStart + 1 },
    'renamed',
    { isCancellationRequested: false }
  )

  harness.disposeListeners[0]()
  assert.equal(harness.shadowModels[0].disposed, true)
})
