import assert from 'node:assert/strict'
import test from 'node:test'
import { embeddedLanguageAtPosition } from './embeddedLanguage.js'

test('gets the embedded language from the cursor or its preceding token', () => {
  const model = {
    getLanguageId: () => 'xml',
    getLanguageIdAtPosition(_lineNumber, column) {
      if (column === 10) return 'javascript'
      if (column === 20) return 'css'
      return 'xml'
    }
  }

  assert.equal(embeddedLanguageAtPosition(model, { lineNumber: 1, column: 10 }), 'javascript')
  assert.equal(embeddedLanguageAtPosition(model, { lineNumber: 1, column: 11 }), 'javascript')
  assert.equal(embeddedLanguageAtPosition(model, { lineNumber: 1, column: 20 }), 'css')
  assert.equal(embeddedLanguageAtPosition(model, { lineNumber: 1, column: 1 }), undefined)
})
