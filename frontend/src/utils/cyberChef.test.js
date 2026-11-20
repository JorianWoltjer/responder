import assert from 'node:assert/strict'
import test from 'node:test'
import { buildCyberChefUrl, getTextControlSelection } from './cyberChef.js'

function decodeCyberChefInput(url) {
  const params = new URLSearchParams(new URL(url).hash.slice(1))
  assert.equal(params.get('ienc'), '65001')
  const input = params.get('input')
  const bytes = Uint8Array.from(atob(input), (character) => character.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

test('buildCyberChefUrl encodes selected text as UTF-8 Base64', () => {
  const input = 'Hello, 世界! 👩‍💻\n+ / ='

  assert.equal(decodeCyberChefInput(buildCyberChefUrl(input)), input)
})

test('buildCyberChefUrl supports selections larger than a function argument limit', () => {
  const input = 'CyberChef! '.repeat(10_000)

  assert.equal(decodeCyberChefInput(buildCyberChefUrl(input)), input)
})

test('getTextControlSelection returns the selected part of a text control', () => {
  assert.equal(
    getTextControlSelection({ value: 'header value', selectionStart: 2, selectionEnd: 8 }),
    'ader v'
  )
  assert.equal(
    getTextControlSelection({ value: 'header value', selectionStart: 4, selectionEnd: 4 }),
    ''
  )
  assert.equal(getTextControlSelection({ textContent: 'not a control' }), null)
})
