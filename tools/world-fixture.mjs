export function installWorldFixture(generateTile) {
  globalThis.Worker = class InlineTileWorker {
    onmessage = null
    onerror = null
    closed = false
    postMessage(request) {
      setTimeout(() => {
        if (this.closed) return
        try {
          this.onmessage?.({ data: { id: request.id, data: generateTile(request.ix, request.iz, request.lod) } })
        } catch (error) {
          this.onerror?.(error)
        }
      }, 0)
    }
    terminate() {
      this.closed = true
    }
  }
  const context = {
    fillRect() {},
    fillText() {},
    beginPath() {},
    stroke() {},
    moveTo() {},
    bezierCurveTo() {},
  }
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  }
}
