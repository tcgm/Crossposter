/**
 * Shared helper functions, inlined as source text into every injected fill script.
 * They run inside the target page's isolated world, so they can't import anything —
 * everything the fill scripts need lives here as plain function bodies.
 */
export const RUNTIME_HELPERS = `
  function cpFindOne(selectors) {
    for (const sel of selectors) {
      const el = document.querySelector(sel)
      if (el) return el
    }
    return null
  }

  function cpSetNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  function cpTypeIntoContentEditable(el, text) {
    el.focus()
    // Select any existing content and remove it first.
    const sel = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(el)
    sel.removeAllRanges()
    sel.addRange(range)
    document.execCommand('delete', false, undefined)
    // execCommand('insertText') is what most rich editors (React/Draft/Slate/Lexical
    // based composers on these sites) listen to correctly, unlike a raw textContent set.
    const ok = document.execCommand('insertText', false, text)
    if (!ok) {
      el.textContent = text
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
    }
  }

  function cpPasteIntoContentEditable(el, html, plainText) {
    el.focus()
    const sel = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(el)
    sel.removeAllRanges()
    sel.addRange(range)
    document.execCommand('delete', false, undefined)

    // Rich editors built on ProseMirror/Draft.js/Lexical parse formatting from a
    // real 'paste' ClipboardEvent, not from execCommand('insertText') — that path
    // only ever produces plain text. We synthesize the same event a real paste
    // would fire, with both text/html and text/plain on the clipboard data, and
    // let the page's own paste handler do the parsing.
    const data = new DataTransfer()
    data.setData('text/html', html)
    data.setData('text/plain', plainText)
    const pasteEvent = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
    const notCanceled = el.dispatchEvent(pasteEvent)
    if (notCanceled) {
      // Nothing called preventDefault() on our synthetic paste, meaning no listener
      // consumed it — fall back to plain-text insertion so the draft isn't lost.
      document.execCommand('insertText', false, plainText)
    }
  }

  function cpWaitFor(selectors, timeoutMs) {
    return new Promise((resolve, reject) => {
      const start = Date.now()
      const tick = () => {
        const el = cpFindOne(selectors)
        if (el) return resolve(el)
        if (Date.now() - start > timeoutMs) return reject(new Error('Timed out waiting for compose box. The site may have changed its layout.'))
        setTimeout(tick, 150)
      }
      tick()
    })
  }
`
