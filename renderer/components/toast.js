// renderer/components/toast.js
export function toast(message, kind = 'ok') {
  const el = document.createElement('div')
  el.className = `toast${kind === 'error' ? ' toast--error' : ''}`
  el.textContent = message
  document.getElementById('toasts').append(el)
  setTimeout(() => el.remove(), 3500)
}
