import { embeddedLanguageAtPosition } from './embeddedLanguage.js'
import { createEmbeddedModelManager } from './embeddedModels.js'

const REGISTRATIONS_KEY = Symbol.for('responder.embeddedScriptRename.registrations')

export function embeddedRenameLanguage(model, position, tokenize) {
  const language = embeddedLanguageAtPosition(model, position, tokenize)
  return language === 'javascript' ? language : undefined
}

async function loadMonacoRenameAdapter(monaco) {
  const [{ LibFiles, RenameAdapter }, { WorkerManager }] = await Promise.all([
    import('monaco-editor/languages/features/typescript/languageFeatures.js'),
    import('monaco-editor/languages/features/typescript/workerManager.js')
  ])
  const workerManager = new WorkerManager('javascript', monaco.typescript.javascriptDefaults)
  const worker = (...resources) => workerManager.getLanguageServiceWorker(...resources)
  const adapter = new RenameAdapter(new LibFiles(worker), worker)

  return {
    provideRenameEdits(...args) {
      return adapter.provideRenameEdits(...args)
    },
    dispose() {
      workerManager.dispose()
    }
  }
}

function sameResource(left, right) {
  return left?.toString() === right?.toString()
}

export function createEmbeddedScriptRenameProvider(
  monaco,
  loadAdapter = () => loadMonacoRenameAdapter(monaco)
) {
  const embeddedModels = createEmbeddedModelManager(monaco, 'embedded-script-rename')
  let adapterPromise
  let disposed = false

  function adapter() {
    adapterPromise ??= Promise.resolve(loadAdapter())
    return adapterPromise
  }

  return {
    async provideRenameEdits(model, position, newName, token) {
      const language = embeddedRenameLanguage(model, position, () =>
        monaco.editor.tokenize(model.getValue(), model.getLanguageId())
      )
      if (!language || disposed) return

      const embeddedModel = embeddedModels.get(model, language)
      const renameAdapter = await adapter()
      if (disposed || token.isCancellationRequested || model.isDisposed()) return

      const result = await renameAdapter.provideRenameEdits(
        embeddedModel,
        position,
        newName,
        token
      )
      if (!result?.edits) return result

      return {
        ...result,
        edits: result.edits
          .filter((edit) => sameResource(edit.resource, embeddedModel.uri))
          .map((edit) => ({ ...edit, resource: model.uri }))
      }
    },

    dispose() {
      if (disposed) return
      disposed = true
      embeddedModels.dispose()
      adapterPromise?.then((renameAdapter) => renameAdapter.dispose?.())
    }
  }
}

let registration

function disposeRegistration(value) {
  value?.provider.dispose()
  value?.disposables.forEach((disposable) => disposable.dispose())
}

export function registerEmbeddedScriptRename(monaco) {
  if (!monaco) return

  globalThis[REGISTRATIONS_KEY] ??= new WeakMap()
  const registrations = globalThis[REGISTRATIONS_KEY]
  if (registration?.monaco === monaco && registrations.get(monaco) === registration) return

  if (registration && registration.monaco !== monaco) {
    disposeRegistration(registration)
    registrations.delete(registration.monaco)
  }
  disposeRegistration(registrations.get(monaco))

  const provider = createEmbeddedScriptRenameProvider(monaco)
  registration = {
    monaco,
    provider,
    disposables: ['html', 'xml'].map((language) =>
      monaco.languages.registerRenameProvider(language, provider)
    )
  }
  registrations.set(monaco, registration)
}
