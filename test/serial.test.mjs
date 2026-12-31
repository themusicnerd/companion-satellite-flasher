import assert from 'node:assert/strict'
import test from 'node:test'
import { createTimedRead } from '../shared/serial.mjs'

test('keeps a reply that arrives after quiet periods', async () => {
  let controller
  const reader = new ReadableStream({ start: (value) => { controller = value } }).getReader()
  const read = createTimedRead(reader, 10)
  assert.deepEqual(await read(), { timeout: true })
  assert.deepEqual(await read(), { timeout: true })
  controller.enqueue('PROVISION-')
  controller.enqueue('OK')
  assert.equal((await read()).value, 'PROVISION-')
  assert.equal((await read()).value, 'OK')
  await reader.cancel()
})
