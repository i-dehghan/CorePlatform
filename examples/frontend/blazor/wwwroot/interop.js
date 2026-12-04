import './wcp/auto-complete.js'

export function bindSearch(element, items, receiver) {
  const controller = new AbortController()
  const root = element.getRootNode()
  const observer = new MutationObserver(() => {
    if (!element.isConnected) {
      controller.abort()
      observer.disconnect()
    }
  })
  observer.observe(root, { childList: true, subtree: true })

  element.addEventListener('wcp-select', event => {
    receiver.invokeMethodAsync('SelectUser', event.detail.value)
      .catch(error => {
        if (element.isConnected) console.error(error)
      })
  }, { signal: controller.signal })
  element.items = items
}
