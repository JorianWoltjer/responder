<script>
  import { onDestroy } from 'svelte'
  import { SvelteMap } from 'svelte/reactivity'
  import EditorCard from '@/components/EditorCard.svelte'
  import HeaderEditor from '@/components/HeaderEditor.svelte'
  import ResponseDelivery from '@/components/ResponseDelivery.svelte'
  import ToastRegion from '@/components/ToastRegion.svelte'
  import { buildCyberChefUrl, getTextControlSelection } from '@/utils/cyberChef'
  import { DEFAULT_CSRF_REQUEST } from '@/utils/csrfPoc'
  import { getContentTypeForExtension, getContentTypeForPath } from '@/utils/mimeTypes'
  import { loadResponseDraft, saveResponseDraft } from '@/utils/responseDraft'
  import { buildResponsePath, parseResponseUrl } from '@/utils/responseUrl'

  const LANGUAGE_EXTENSIONS = {
    javascript: 'js',
    plain: 'txt'
  }
  const responseOrigin = typeof location === 'undefined' ? 'https://example.com' : location.origin
  const initialCode = '<h1>Hello, world!</h1>'
  const initialFilename = 'poc.html'
  const initialStatus = 200
  const initialDelay = 0
  const initialHeaders = [['Content-Type', 'text/html; charset=utf-8']]
  const encoder = new TextEncoder()
  const savedDraft = loadResponseDraft()

  let code = $state(savedDraft?.code ?? initialCode)
  let gistUrl = $state(savedDraft?.gistUrl ?? '')
  let language = $state(savedDraft?.language ?? 'html')
  let filename = $state(savedDraft?.filename ?? initialFilename)
  let status = $state(savedDraft?.status ?? initialStatus)
  let delay = $state(savedDraft ? savedDraft.delay : initialDelay)
  let headers = $state((savedDraft?.headers ?? initialHeaders).map((row) => [...row]))
  let activePanel = $state(savedDraft?.activePanel ?? null)
  let previewOpen = $state(savedDraft?.previewOpen ?? false)
  let csrfRequest = $state(savedDraft?.csrfRequest ?? DEFAULT_CSRF_REQUEST)
  let toasts = $state([])
  let editorSelection = $state('')
  let bodyLength = $derived(encoder.encode(code).length)

  let nextToastId = 1
  const toastTimers = new SvelteMap()

  let url = $derived(
    buildResponsePath({
      body: code,
      gist: activePanel === 'gist' ? gistUrl : undefined,
      filename,
      status,
      delay,
      headers,
      origin: responseOrigin
    })
  )

  let previewResponseUrl = $derived(
    previewOpen
      ? delay === 0
        ? url
        : buildResponsePath({
            body: code,
            gist: activePanel === 'gist' ? gistUrl : undefined,
            filename,
            status,
            delay: 0,
            headers,
            origin: responseOrigin
          })
      : ''
  )

  const initialUrl = buildResponsePath({
    body: initialCode,
    filename: initialFilename,
    status: initialStatus,
    delay: initialDelay,
    headers: initialHeaders,
    origin: responseOrigin
  })
  let dirty = $derived(url !== initialUrl)

  $effect(() => {
    saveResponseDraft({
      code,
      gistUrl,
      language,
      filename,
      status,
      delay,
      headers,
      activePanel,
      previewOpen,
      csrfRequest
    })
  })

  function setContentType(contentType) {
    if (!contentType) return

    const index = headers.findIndex(([name]) => name.trim().toLowerCase() === 'content-type')
    headers =
      index < 0
        ? [...headers, ['Content-Type', contentType]]
        : headers.map((row, rowIndex) => (rowIndex === index ? [row[0], contentType] : [...row]))
  }

  function setFilename(value) {
    filename = value.replace(/^\/+/, '')
    setContentType(getContentTypeForPath(filename))
  }

  function setLanguage(nextLanguage) {
    language = nextLanguage
    const extension = LANGUAGE_EXTENSIONS[nextLanguage] ?? nextLanguage
    filename = /\.[^./]+$/.test(filename)
      ? filename.replace(/\.[^./]+$/, `.${extension}`)
      : `${filename || 'poc'}.${extension}`
    setContentType(getContentTypeForExtension(extension))
  }

  function openResponse() {
    window.open(url, '_blank', 'noopener')
  }

  function selectedText(target) {
    if (target?.closest?.('.monaco-editor')) return editorSelection

    const controlSelection = getTextControlSelection(target)
    if (controlSelection !== null) return controlSelection

    return window.getSelection()?.toString() ?? ''
  }

  function openSelectionInCyberChef(target) {
    const selection = selectedText(target)
    if (!selection) {
      showToast('No text selected', 'Select some text before opening CyberChef.', 'warning', 3000)
      return
    }

    window.open(buildCyberChefUrl(selection), '_blank', 'noopener')
  }

  function languageForResponse(filenameValue, responseHeaders) {
    const contentType = responseHeaders
      .find(([name]) => name.trim().toLowerCase() === 'content-type')?.[1]
      ?.split(';', 1)[0]
      .trim()
      .toLowerCase()
    const extension = filenameValue.split('/').at(-1)?.split('.').at(-1)?.toLowerCase()

    if (contentType === 'text/html' || extension === 'html' || extension === 'htm') return 'html'
    if (
      contentType === 'text/javascript' ||
      contentType === 'application/javascript' ||
      ['js', 'mjs', 'cjs'].includes(extension)
    )
      return 'javascript'
    if (
      contentType === 'application/json' ||
      contentType?.endsWith('+json') ||
      extension === 'json'
    )
      return 'json'
    if (
      contentType === 'application/xml' ||
      contentType === 'text/xml' ||
      contentType === 'image/svg+xml' ||
      contentType?.endsWith('+xml') ||
      ['xml', 'svg'].includes(extension)
    )
      return 'xml'
    if (contentType === 'text/css' || extension === 'css') return 'css'
    return 'plain'
  }

  function loadResponseUrl(value) {
    try {
      const response = parseResponseUrl(value, responseOrigin)
      code = response.body
      gistUrl = response.gist ?? ''
      filename = response.filename
      status = response.status
      delay = response.delay
      headers = response.headers
      language = languageForResponse(filename, headers)
      activePanel = response.gist === undefined ? null : 'gist'
      showToast('Response URL loaded', 'The editor now reflects the pasted URL.', 'success', 3000)
    } catch (error) {
      showToast('Could not load response URL', error.message, 'warning', 5000)
    }
  }

  function showToast(title, detail, type = 'info', life = 5000) {
    const id = nextToastId++
    toasts = [...toasts, { id, title, detail, type }]
    toastTimers.set(
      id,
      setTimeout(() => dismissToast(id), life)
    )
  }

  function dismissToast(id) {
    clearTimeout(toastTimers.get(id))
    toastTimers.delete(id)
    toasts = toasts.filter((toast) => toast.id !== id)
  }

  function handleKeydown(event) {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.shiftKey &&
      event.key.toLowerCase() === 's'
    ) {
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) openSelectionInCyberChef(event.target)
      return
    }

    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key === 'Enter'
    ) {
      if (event.target?.closest?.('.csrf-panel textarea')) return

      event.preventDefault()
      event.stopPropagation()
      // Defer opening so the browser does not detect Ctrl/Meta and apply its "open in new tab" behavior.
      if (!event.repeat) setTimeout(openResponse, 0)
      return
    }

    if (
      (!event.ctrlKey && !event.metaKey) ||
      event.altKey ||
      event.shiftKey ||
      event.key.toLowerCase() !== 'p'
    )
      return

    event.preventDefault()
    if (!event.repeat) previewOpen = !previewOpen
  }

  function handleBeforeUnload(event) {
    if (!dirty) return
    event.preventDefault()
    event.returnValue = ''
  }

  onDestroy(() => {
    toastTimers.forEach((timer) => clearTimeout(timer))
    toastTimers.clear()
  })
</script>

<svelte:window onkeydowncapture={handleKeydown} onbeforeunload={handleBeforeUnload} />

<div class="app-shell">
  <header class="site-header">
    <a
      class="brand"
      href="https://github.com/JorianWoltjer/responder"
      target="_blank"
      rel="noreferrer"
      aria-label="Responder on GitHub"
    >
      <span class="brand-mark"><img src="/favicon.ico" alt="" /></span>
      <span class="brand-name">Responder</span>
    </a>
  </header>

  <main class="workspace">
    <EditorCard
      bind:code
      bind:language
      bind:activePanel
      bind:previewOpen
      bind:gistUrl
      bind:csrfRequest
      {previewResponseUrl}
      onlanguagechange={setLanguage}
      onfilename={setFilename}
      onselectionchange={(selection) => (editorSelection = selection)}
      ontoast={showToast}
    />

    <aside class="config-card" aria-label="Response configuration">
      <div class="config-content">
        <HeaderEditor bind:headers bind:status {bodyLength} />
      </div>

      <ResponseDelivery
        {filename}
        bind:delay
        {url}
        onfilename={setFilename}
        onopen={openResponse}
        onpasteurl={loadResponseUrl}
        onusegist={() => (activePanel = 'gist')}
        ontoast={showToast}
      />
    </aside>
  </main>
</div>

<ToastRegion {toasts} ondismiss={dismissToast} />

<style>
  .app-shell {
    width: 100%;
    min-height: 100vh;
    min-height: 100dvh;
    margin: 0 auto;
    padding: 0 2rem 2rem;
  }

  .site-header {
    display: flex;
    align-items: center;
    height: 5.5rem;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    width: fit-content;
    color: inherit;
    text-decoration: none;
  }

  .brand-mark {
    display: grid;
    place-items: center;
    transition: transform 180ms ease;
  }

  .brand:hover .brand-mark {
    transform: scaleX(-1);
  }

  .brand-mark img {
    width: 2rem;
    height: 2rem;
  }

  .brand-name {
    color: var(--accent);
    font-size: 2rem;
    font-weight: 720;
    letter-spacing: -0.025em;
    transition: color 160ms ease;
  }

  .brand:hover .brand-name {
    color: var(--accent-hover);
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(28rem, 1fr);
    gap: 2rem;
    min-height: calc(100vh - 7.5rem);
    min-height: calc(100dvh - 7.5rem);
  }

  .config-card {
    display: flex;
    overflow: hidden;
    min-width: 0;
    height: calc(100vh - 7.5rem);
    height: calc(100dvh - 7.5rem);
    min-height: 34rem;
    flex-direction: column;
    padding-left: 2rem;
    border-left: 1px solid var(--border);
  }

  .config-content {
    display: flex;
    overflow: hidden;
    flex: 1;
    min-height: 0;
    flex-direction: column;
  }

  @media (max-width: 980px) {
    .app-shell {
      padding: 0 1rem 1.5rem;
    }

    .workspace {
      grid-template-columns: 1fr;
      gap: 1.5rem;
    }

    .config-card {
      overflow: visible;
      width: 100%;
      height: auto;
      min-height: 0;
      padding: 0;
      border-left: 0;
    }

    .config-content {
      overflow: visible;
    }
  }

  @media (max-width: 620px) {
    .site-header {
      height: 4.5rem;
    }

    .brand-name {
      font-size: 1.6rem;
    }

    .brand-mark img {
      width: 1.65rem;
      height: 1.65rem;
    }

    .config-content {
      padding-right: 0;
      padding-left: 0;
    }
  }
</style>
