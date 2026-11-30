import assert from 'node:assert/strict'
import test from 'node:test'
import {
  RESPONSE_DRAFT_STORAGE_KEY,
  loadResponseDraft,
  saveResponseDraft
} from './responseDraft.js'

function createStorage() {
  const values = new Map()
  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
    removeItem(key) {
      values.delete(key)
    }
  }
}

function createDraft() {
  return {
    code: '<h1>Duplicated</h1>',
    gistUrl: 'https://gist.github.com/user/0123456789abcdef0123456789abcdef',
    language: 'html',
    filename: 'duplicate.html',
    status: 201,
    delay: 250,
    headers: [
      ['Content-Type', 'text/html'],
      ['Set-Cookie', 'first=1'],
      ['Set-Cookie', 'second=2']
    ],
    activePanel: 'csrf',
    previewOpen: true,
    csrfRequest: 'POST /duplicate HTTP/1.1\nHost: example.com\n\nvalue=1'
  }
}

test('round-trips the complete response draft', () => {
  const storage = createStorage()
  const draft = createDraft()

  assert.equal(saveResponseDraft(draft, storage), true)
  assert.deepEqual(loadResponseDraft(storage), draft)
})

test('preserves an empty numeric input as null', () => {
  const storage = createStorage()
  const draft = { ...createDraft(), delay: undefined }

  saveResponseDraft(draft, storage)

  assert.equal(loadResponseDraft(storage).delay, null)
})

test('clears the draft on refresh but keeps it for a duplicated-tab restore', () => {
  const storage = createStorage()
  const draft = createDraft()

  saveResponseDraft(draft, storage)
  assert.deepEqual(loadResponseDraft(storage, 'back_forward'), draft)
  assert.equal(loadResponseDraft(storage, 'reload'), null)
  assert.equal(storage.getItem(RESPONSE_DRAFT_STORAGE_KEY), null)
})

test('ignores malformed stored drafts', () => {
  const storage = createStorage()
  storage.setItem(RESPONSE_DRAFT_STORAGE_KEY, '{invalid json')
  assert.equal(loadResponseDraft(storage), null)

  storage.setItem(
    RESPONSE_DRAFT_STORAGE_KEY,
    JSON.stringify({ ...createDraft(), headers: [['broken']] })
  )
  assert.equal(loadResponseDraft(storage), null)
})

test('does not interrupt editing when session storage is unavailable', () => {
  const unavailableStorage = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('full')
    }
  }

  assert.equal(loadResponseDraft(unavailableStorage), null)
  assert.equal(saveResponseDraft(createDraft(), unavailableStorage), false)
  assert.equal(saveResponseDraft(createDraft()), false)
})
