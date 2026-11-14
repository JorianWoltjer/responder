import assert from 'node:assert/strict'
import test from 'node:test'
import { withHtmlEmbeddedLanguages } from './xmlEmbeddedLanguages.js'

test('adds Monaco HTML script and style embedding to the Monaco XML tokenizer', () => {
  const xmlRoot = [/xml/]
  const scriptRule = [/<script/, ['', { token: 'tag', next: '@script' }]]
  const styleRule = [/<style/, ['', { token: 'tag', next: '@style' }]]
  const ordinaryHtmlRule = [/<div/, ['', { token: 'tag', next: '@otherTag' }]]
  const script = [[/>/, { nextEmbedded: 'text/javascript' }]]
  const scriptEmbedded = [[/<\/script/, { nextEmbedded: '@pop' }]]
  const style = [[/>/, { nextEmbedded: 'text/css' }]]
  const styleEmbedded = [[/<\/style/, { nextEmbedded: '@pop' }]]
  const xmlLanguage = { tokenizer: { root: xmlRoot, tag: [/attribute/] } }
  const htmlLanguage = {
    tokenizer: {
      root: [ordinaryHtmlRule, scriptRule, styleRule],
      otherTag: [/html/],
      script,
      scriptEmbedded,
      style,
      styleEmbedded
    }
  }

  const language = withHtmlEmbeddedLanguages(xmlLanguage, htmlLanguage)

  assert.deepEqual(language.tokenizer.root, [scriptRule, styleRule, ...xmlRoot])
  assert.equal(language.tokenizer.tag, xmlLanguage.tokenizer.tag)
  assert.equal(language.tokenizer.script, script)
  assert.equal(language.tokenizer.scriptEmbedded, scriptEmbedded)
  assert.equal(language.tokenizer.style, style)
  assert.equal(language.tokenizer.styleEmbedded, styleEmbedded)
  assert.equal(language.tokenizer.otherTag, undefined)
})
