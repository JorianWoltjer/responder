const CYBERCHEF_URL = 'https://gchq.github.io/CyberChef/'
const BASE64_CHUNK_SIZE = 20_000

function bytesToBase64(bytes) {
  let binary = ''

  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + BASE64_CHUNK_SIZE))
  }

  return btoa(binary)
}

export function buildCyberChefUrl(input) {
  const base64Input = bytesToBase64(new TextEncoder().encode(input))
  return `${CYBERCHEF_URL}#input=${encodeURIComponent(base64Input)}&ienc=65001`
}

export function getTextControlSelection(target) {
  if (
    typeof target?.value !== 'string' ||
    typeof target.selectionStart !== 'number' ||
    typeof target.selectionEnd !== 'number'
  )
    return null

  return target.value.slice(target.selectionStart, target.selectionEnd)
}
