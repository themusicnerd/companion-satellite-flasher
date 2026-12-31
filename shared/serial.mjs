// A read that is still waiting stays queued on the reader, so it must be reused
// after a timeout. Starting another read would leave the next reply unseen.
export function createTimedRead(reader, timeoutMs) {
  let pending
  return async () => {
    pending ??= reader.read()
    let timer
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve({ timeout: true }), timeoutMs) })
    try {
      const result = await Promise.race([pending, timeout])
      if (!result.timeout) pending = undefined
      return result
    } finally {
      clearTimeout(timer)
    }
  }
}
