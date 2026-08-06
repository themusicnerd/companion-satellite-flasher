import { DEVICES, OWNER, classifyStatus, findReleaseAsset, getDevice, getVariant, inferVariant } from '../shared/catalog.mjs'

const releaseCache = new Map()

export function validateAddress(value) {
  const address = String(value ?? '').trim()
  if (!address || address.length > 253 || !/^[a-zA-Z0-9.-]+$/.test(address)) throw new Error('Enter a valid IPv4 address or hostname')
  return address
}

export function compareVersions(left, right) {
  const parts = (value) => String(value ?? '').replace(/^v/i, '').split(/[^0-9]+/).filter(Boolean).map(Number)
  const a = parts(left)
  const b = parts(right)
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference) return Math.sign(difference)
  }
  return 0
}

export async function fetchLatestRelease(device, fetchImpl = fetch) {
  const cached = releaseCache.get(device.repo)
  if (cached && cached.expires > Date.now()) return cached.value
  const response = await fetchImpl(`https://api.github.com/repos/${OWNER}/${device.repo}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'companion-satellite-flasher' },
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error(`GitHub release lookup failed (${response.status})`)
  const value = await response.json()
  releaseCache.set(device.repo, { value, expires: Date.now() + 300000 })
  return value
}

export async function probeDevice(address, fetchImpl = fetch) {
  const safeAddress = validateAddress(address)
  const response = await fetchImpl(`http://${safeAddress}:9999/api/status`, { signal: AbortSignal.timeout(4000) })
  if (!response.ok) throw new Error(`Device status returned HTTP ${response.status}`)
  const status = await response.json()
  return {
    address: safeAddress,
    name: status.deviceName ?? status.deviceId ?? safeAddress,
    deviceId: classifyStatus(status),
    status,
  }
}

export async function updateDevice(address, password = '', fetchImpl = fetch) {
  const discovered = await probeDevice(address, fetchImpl)
  const device = getDevice(discovered.deviceId)
  if (!device) throw new Error('The responding device is not a supported M5/LEDMatrix satellite')
  const variant = getVariant(device, inferVariant(discovered.status, device))
  const release = await fetchLatestRelease(device, fetchImpl)
  const asset = findReleaseAsset(release, device, variant, 'ota')
  if (!asset) throw new Error(`No ${variant.name} OTA image found in ${release.tag_name}`)

  if (discovered.status?.firmware && compareVersions(discovered.status.firmware, release.tag_name) >= 0) {
    return {
      device: device.name,
      variant: variant.name,
      release: release.tag_name,
      skipped: true,
      message: `${discovered.status.firmware} is already current or newer than ${release.tag_name}`,
    }
  }

  const firmwareResponse = await fetchImpl(asset.browser_download_url, {
    headers: { 'User-Agent': 'companion-satellite-flasher' },
    signal: AbortSignal.timeout(60000),
  })
  if (!firmwareResponse.ok) throw new Error(`Firmware download failed (${firmwareResponse.status})`)
  const firmware = await firmwareResponse.blob()
  const form = new FormData()
  form.append('firmware', firmware, asset.name)
  const headers = password ? { Authorization: `Basic ${Buffer.from(`admin:${password}`).toString('base64')}` } : {}
  const updateResponse = await fetchImpl(`http://${discovered.address}:9999/update`, {
    method: 'POST',
    headers,
    body: form,
    signal: AbortSignal.timeout(120000),
  })
  const responseText = await updateResponse.text()
  if (!updateResponse.ok) throw new Error(responseText || `OTA upload failed (${updateResponse.status})`)
  return { device: device.name, variant: variant.name, release: release.tag_name, asset: asset.name, response: responseText }
}

export { DEVICES }
