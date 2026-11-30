export const RESPONSE_DRAFT_STORAGE_KEY = 'responder:response-draft'

const PANELS = new Set([null, 'csrf', 'gist'])

function isString(value) {
  return typeof value === 'string'
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function isHeaderList(value) {
  return (
    Array.isArray(value) &&
    value.every(
      (header) =>
        Array.isArray(header) && header.length === 2 && header.every((part) => isString(part))
    )
  )
}

function isResponseDraft(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    isString(value.code) &&
    isString(value.gistUrl) &&
    isString(value.language) &&
    isString(value.filename) &&
    isFiniteNumber(value.status) &&
    (value.delay === null || isFiniteNumber(value.delay)) &&
    isHeaderList(value.headers) &&
    PANELS.has(value.activePanel) &&
    typeof value.previewOpen === 'boolean' &&
    isString(value.csrfRequest)
  )
}

function getSessionStorage(storage) {
  if (storage) return storage

  try {
    return globalThis.sessionStorage
  } catch {
    return undefined
  }
}

function getNavigationType() {
  try {
    return globalThis.performance?.getEntriesByType?.('navigation')[0]?.type
  } catch {
    return undefined
  }
}

/**
 * Load the response editor's state from this tab's session-storage namespace.
 * Chromium gives a duplicated tab an independent clone of this namespace.
 */
export function loadResponseDraft(storage, navigationType = getNavigationType()) {
  try {
    const target = getSessionStorage(storage)
    if (!target) return null

    // Chromium loads a duplicated tab as a history restore ("back_forward"),
    // while an explicit refresh is "reload". Clear only the latter, after any
    // beforeunload confirmation has already been accepted.
    if (navigationType === 'reload') {
      target.removeItem(RESPONSE_DRAFT_STORAGE_KEY)
      return null
    }

    const serialized = target.getItem(RESPONSE_DRAFT_STORAGE_KEY)
    if (!serialized) return null

    const draft = JSON.parse(serialized)
    if (!isResponseDraft(draft)) return null

    return {
      code: draft.code,
      gistUrl: draft.gistUrl,
      language: draft.language,
      filename: draft.filename,
      status: draft.status,
      delay: draft.delay,
      headers: draft.headers.map((header) => [...header]),
      activePanel: draft.activePanel,
      previewOpen: draft.previewOpen,
      csrfRequest: draft.csrfRequest
    }
  } catch {
    return null
  }
}

/**
 * Persist each edit so duplicate-tab does not depend on Chromium's delayed
 * native form-state snapshot. Returns false if storage is unavailable or full;
 * editing should continue normally in either case.
 */
export function saveResponseDraft(draft, storage) {
  try {
    const target = getSessionStorage(storage)
    if (!target) return false

    target.setItem(
      RESPONSE_DRAFT_STORAGE_KEY,
      JSON.stringify({
        ...draft,
        delay: draft.delay ?? null,
        headers: draft.headers.map((header) => [...header])
      })
    )
    return true
  } catch {
    return false
  }
}
