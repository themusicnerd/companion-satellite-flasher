import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Bonjour } from 'bonjour-service'
import { probeDevice, updateDevice, validateAddress } from './core.mjs'

const root = fileURLToPath(new URL('../dist', import.meta.url))
const host = process.env.FLASHER_HOST || '127.0.0.1'
const port = Number(process.env.FLASHER_PORT || 4173)
const apiToken = process.env.FLASHER_API_TOKEN || ''
const configuredOrigins = new Set((process.env.FLASHER_ALLOWED_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean))
const discovered = new Map()

if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !apiToken) {
  throw new Error('FLASHER_API_TOKEN is required when FLASHER_HOST is not loopback')
}
const bonjour = new Bonjour()
const browser = bonjour.find({ type: 'companion-satellite', protocol: 'tcp' })

function serviceAddresses(service) {
  return (service.addresses ?? []).filter((address) => /^\d{1,3}(\.\d{1,3}){3}$/.test(address))
}

browser.on('up', (service) => {
  for (const address of serviceAddresses(service)) discovered.set(address, { address, name: service.name, lastSeen: Date.now() })
})
browser.on('down', (service) => {
  for (const address of serviceAddresses(service)) discovered.delete(address)
})

const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
}

function setCors(req, res) {
  const origin = req.headers.origin
  if (origin && (configuredOrigins.has(origin) || /^https:\/\/themusicnerd\.github\.io$/.test(origin) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin)
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Flasher-Token')
  res.setHeader('Access-Control-Allow-Private-Network', 'true')
  res.setHeader('Vary', 'Origin')
}

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

async function readJson(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 65536) throw new Error('Request body is too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

function tokenMatches(provided) {
  if (!apiToken) return true
  const expectedBuffer = Buffer.from(apiToken)
  const providedBuffer = Buffer.from(String(provided ?? ''))
  return expectedBuffer.length === providedBuffer.length && timingSafeEqual(expectedBuffer, providedBuffer)
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return }
  if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true, discovery: 'mDNS', bind: `${host}:${port}`, authRequired: Boolean(apiToken) })
  if (!tokenMatches(req.headers['x-flasher-token'])) return json(res, 401, { error: 'A valid bridge API token is required' })
  if (req.method === 'GET' && url.pathname === '/api/devices') {
    const results = await Promise.allSettled([...discovered.values()].map((item) => probeDevice(item.address)))
    const devices = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
    return json(res, 200, { devices })
  }
  if (req.method === 'POST' && url.pathname === '/api/probe') {
    const body = await readJson(req)
    return json(res, 200, { device: await probeDevice(validateAddress(body.address)) })
  }
  if (req.method === 'POST' && url.pathname === '/api/ota') {
    const body = await readJson(req)
    return json(res, 200, await updateDevice(validateAddress(body.address), String(body.password ?? '')))
  }
  return json(res, 404, { error: 'API endpoint not found' })
}

async function serveStatic(res, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname.slice(1)
  relative = normalize(relative).replace(/^(\.\.(\/|\\|$))+/, '')
  let file = join(root, relative)
  try {
    if (!(await stat(file)).isFile()) throw new Error('not file')
  } catch {
    file = join(root, 'index.html')
  }
  const content = await readFile(file)
  res.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream', 'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600' })
  res.end(content)
}

const server = createServer(async (req, res) => {
  setCors(req, res)
  try {
    const url = new URL(req.url, `http://${req.headers.host || `${host}:${port}`}`)
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url)
    else await serveStatic(res, url.pathname)
  } catch (error) {
    console.error(error)
    json(res, 500, { error: error instanceof Error ? error.message : String(error) })
  }
})

server.listen(port, host, () => {
  console.log(`Companion Satellite Flasher: http://${host}:${port}`)
  console.log(`mDNS discovery is active; API token protection is ${apiToken ? 'enabled' : 'disabled (loopback only)'}.`)
})

function shutdown() {
  browser.stop()
  bonjour.destroy()
  server.close(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
