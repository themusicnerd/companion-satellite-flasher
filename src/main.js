import './styles.css'
import { DEVICES, OWNER, findReleaseAsset, getDevice, getPageBasePath, getVariant } from '../shared/catalog.mjs'

const app = document.querySelector('#app')
const releaseCache = new Map()
let selectedDeviceId = DEVICES[0].id
let selectedVariantId = DEVICES[0].variants[0].id
let manifestUrl = null
let batchTotal = 1
let batchDone = 0
let fleet = []

const bridgeCandidates = [...new Set([`${location.origin}${getPageBasePath(location.pathname)}`, location.origin, 'http://127.0.0.1:4173'])]
let activeBridge = bridgeCandidates[0]

app.innerHTML = `
  <header class="hero shell">
    <nav>
      <a class="brand" href="#top"><span class="brand-mark">C</span><span>Satellite Flasher</span></a>
      <div class="nav-links"><a href="#usb">USB install</a><a href="#ota">Fleet OTA</a><a href="https://github.com/${OWNER}/companion-satellite-flasher" target="_blank" rel="noreferrer">GitHub ↗</a></div>
    </nav>
    <div class="hero-grid" id="top">
      <div>
        <p class="eyebrow">Companion hardware, ready for showtime</p>
        <h1>Flash one.<br><span>Update the fleet.</span></h1>
        <p class="lede">Install the latest firmware over USB, then discover and update compatible M5 and LEDMatrix satellites across your LAN.</p>
        <div class="hero-actions"><a class="primary button" href="#usb">Install a new device</a><a class="secondary button" href="#ota">Update existing devices</a></div>
      </div>
      <img class="hero-art" src="./device-family.webp" alt="NanoC6, Atom Matrix, AtomS3, M5StickC and LED Matrix Companion devices" />
    </div>
  </header>

  <main>
    <section class="shell section" id="usb">
      <div class="section-heading"><div><p class="eyebrow">01 · USB installer</p><h2>Choose your hardware</h2></div><span class="support-pill" id="serial-support">Checking Web Serial…</span></div>
      <div class="device-grid" id="device-grid"></div>

      <div class="installer panel">
        <div class="step-rail"><span class="active">1 Select</span><span>2 Connect</span><span>3 Configure</span></div>
        <div class="installer-grid">
          <div>
            <p class="eyebrow">Selected firmware</p>
            <h3 id="selected-name"></h3>
            <p class="muted" id="selected-description"></p>
            <label class="field" id="variant-wrap"><span>Network variant</span><select id="variant-select"></select></label>
            <div class="release-card"><span>Latest release</span><strong id="release-version">Loading…</strong><a id="release-link" target="_blank" rel="noreferrer">Release notes ↗</a></div>
          </div>
          <div class="install-action">
            <div class="batch-row">
              <label class="field"><span>Devices in this batch</span><input id="batch-total" type="number" min="1" max="50" value="1" /></label>
              <div class="batch-count"><span>Completed</span><strong id="batch-progress">0 / 1</strong></div>
            </div>
            <details class="provision-box">
              <summary>Optional configuration preset</summary>
              <p class="fine-print">Blank fields are not changed. For an open Wi-Fi network, enter its SSID and leave the password blank.</p>
              <label class="field"><span>Wi-Fi SSID</span><input id="preset-ssid" autocomplete="off" /></label>
              <label class="field"><span>Wi-Fi password</span><input id="preset-password" type="password" autocomplete="new-password" /></label>
              <label class="field"><span>Companion IP / hostname</span><input id="preset-host" autocomplete="off" /></label>
              <label class="field"><span>Companion Satellite port</span><input id="preset-port" type="number" min="1" max="65535" placeholder="16622" /></label>
              <label class="field"><span>Device name</span><input id="preset-name" maxlength="48" autocomplete="off" /></label>
              <button class="secondary button wide" id="apply-preset" type="button">Connect & apply preset</button>
              <p class="fine-print">Run this after installation. Select the same USB device when the browser asks for a serial port.</p>
            </details>
            <div id="install-button-wrap" class="install-button-wrap"><span class="loading-dot"></span> Preparing latest firmware…</div>
            <button class="secondary button wide" id="mark-complete" disabled>Mark this device complete</button>
            <p class="fine-print">Each USB device requires a user-approved serial connection. Browsers intentionally do not permit unattended multi-device flashing.</p>
          </div>
        </div>
        <div class="guide"><div><span>USB</span><p id="usb-hint"></p></div><div><span>Wi-Fi setup</span><p id="setup-hint"></p></div><div><span>Safety</span><p>Factory images erase the selected device. Confirm the model and variant before installing.</p></div></div>
      </div>
    </section>

    <section class="fleet-section" id="ota">
      <div class="shell section">
        <div class="section-heading"><div><p class="eyebrow">02 · Fleet OTA</p><h2>Discover, verify, update</h2></div><span class="support-pill offline" id="bridge-status">Management bridge offline</span></div>
        <div class="bridge-callout panel" id="bridge-callout">
          <div><h3>LAN access needs the management bridge</h3><p>A browser page cannot browse mDNS or safely upload HTTP firmware across a private network. Run the included bridge locally, or self-host the complete service on a server inside the device network.</p></div>
          <button class="secondary button" id="copy-command">Copy start command</button>
        </div>
        <div class="fleet-toolbar panel">
          <button class="primary button" id="discover">Discover devices</button>
          <form id="manual-form"><input id="manual-ip" placeholder="Manual IP or hostname" autocomplete="off" /><button class="secondary button">Add</button></form>
          <label class="password-field"><span>Bridge API token</span><input id="bridge-token" type="password" placeholder="Required when configured" /></label>
          <label class="password-field"><span>OTA password (optional)</span><input id="ota-password" type="password" placeholder="Device update password" /></label>
        </div>
        <div class="fleet-table panel">
          <div class="fleet-head"><span></span><span>Device</span><span>Address</span><span>Installed</span><span>Connection</span><span>Result</span></div>
          <div id="fleet-body"><div class="empty-state">Start the bridge, then discover devices or add an IP manually.</div></div>
        </div>
        <div class="fleet-footer"><p><strong id="selected-count">0</strong> selected · OTA updates run one at a time and always use application images, never factory images.</p><button class="danger button" id="update-selected" disabled>Update selected</button></div>
      </div>
    </section>

    <section class="shell section notes"><p class="eyebrow">Browser requirements</p><h2>Designed for deliberate, recoverable updates.</h2><div class="note-grid"><article><b>USB flashing</b><p>Use desktop Chrome or Edge on HTTPS or localhost. Connect one supported ESP device at a time.</p></article><article><b>LAN discovery</b><p>mDNS normally stays inside one broadcast domain. Use an mDNS reflector when Companion devices live across VLANs.</p></article><article><b>OTA safeguards</b><p>The bridge identifies the device through its status API and selects only its matching latest release application image.</p></article></div></section>
  </main>
  <footer class="shell"><span>Companion Satellite Flasher</span><span>Not affiliated with Bitfocus, M5Stack, Espressif, or ESPHome.</span></footer>
  <div class="toast" id="toast" role="status"></div>
`

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
}

function toast(message, kind = '') {
  const element = document.querySelector('#toast')
  element.textContent = message
  element.className = `toast show ${kind}`
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => { element.className = 'toast' }, 4200)
}

function renderDeviceGrid() {
  document.querySelector('#device-grid').innerHTML = DEVICES.map((device) => `
    <button class="device-card ${device.id === selectedDeviceId ? 'selected' : ''}" data-device="${device.id}">
      <img src="./${device.image}" alt="${escapeHtml(device.name)}" />
      <span><b>${escapeHtml(device.shortName)}</b><small>${escapeHtml(device.description)}</small></span>
      <i>✓</i>
    </button>`).join('')
  document.querySelectorAll('[data-device]').forEach((button) => button.addEventListener('click', () => selectDevice(button.dataset.device)))
}

async function fetchLatestRelease(device) {
  if (!releaseCache.has(device.repo)) {
    releaseCache.set(device.repo, fetch(`https://api.github.com/repos/${OWNER}/${device.repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    }).then(async (response) => {
      if (!response.ok) throw new Error(`GitHub release lookup failed (${response.status})`)
      return response.json()
    }).catch((error) => {
      releaseCache.delete(device.repo)
      throw error
    }))
  }
  return releaseCache.get(device.repo)
}

async function selectDevice(deviceId) {
  selectedDeviceId = deviceId
  const device = getDevice(deviceId)
  selectedVariantId = device.variants[0].id
  renderDeviceGrid()
  document.querySelector('#selected-name').textContent = device.name
  document.querySelector('#selected-description').textContent = device.description
  document.querySelector('#usb-hint').textContent = device.usbHint
  document.querySelector('#setup-hint').textContent = device.setupHint
  const variantSelect = document.querySelector('#variant-select')
  variantSelect.innerHTML = device.variants.map((variant) => `<option value="${variant.id}">${escapeHtml(variant.name)}</option>`).join('')
  document.querySelector('#variant-wrap').hidden = device.variants.length === 1
  await prepareManifest()
}

async function prepareManifest() {
  const device = getDevice(selectedDeviceId)
  const variant = getVariant(device, selectedVariantId)
  const wrap = document.querySelector('#install-button-wrap')
  wrap.innerHTML = '<span class="loading-dot"></span> Preparing latest firmware…'
  document.querySelector('#mark-complete').disabled = true
  document.querySelector('#release-version').textContent = 'Loading…'
  try {
    const release = await fetchLatestRelease(device)
    const asset = findReleaseAsset(release, device, variant, 'factory')
    if (!asset) throw new Error(`No ${variant.name} factory image was found in ${release.tag_name}`)
    const manifest = {
      name: `${device.name} Companion Satellite`,
      version: release.tag_name,
      new_install_prompt_erase: true,
      new_install_improv_wait_time: 0,
      builds: [{ chipFamily: device.chipFamily, parts: [{ path: asset.browser_download_url, offset: 0 }] }],
    }
    if (manifestUrl) URL.revokeObjectURL(manifestUrl)
    manifestUrl = URL.createObjectURL(new Blob([JSON.stringify(manifest)], { type: 'application/json' }))
    wrap.innerHTML = `<esp-web-install-button manifest="${manifestUrl}"><button slot="activate" class="primary button install-trigger">Connect & install ${escapeHtml(release.tag_name)}</button><span slot="unsupported">Web Serial is unavailable. Use desktop Chrome or Edge.</span></esp-web-install-button>`
    document.querySelector('#release-version').textContent = release.tag_name
    const releaseLink = document.querySelector('#release-link')
    releaseLink.href = release.html_url
    document.querySelector('#mark-complete').disabled = false
  } catch (error) {
    wrap.innerHTML = `<div class="inline-error">${escapeHtml(error.message)}</div>`
    document.querySelector('#release-version').textContent = 'Unavailable'
  }
}

function provisioningPayload() {
  const payload = {}
  const ssid = document.querySelector('#preset-ssid').value.trim()
  const host = document.querySelector('#preset-host').value.trim()
  const port = document.querySelector('#preset-port').value.trim()
  const name = document.querySelector('#preset-name').value.trim()
  if (ssid) {
    payload.ssid = ssid
    payload.password = document.querySelector('#preset-password').value
  }
  if (host) payload.companionHost = host
  if (port) payload.companionPort = Number(port)
  if (name) payload.deviceName = name
  return payload
}

async function applyPresetOverSerial() {
  const payload = provisioningPayload()
  if (!Object.keys(payload).length) throw new Error('Enter at least one optional setting first')
  if (!('serial' in navigator) || !window.isSecureContext) throw new Error('Web Serial requires desktop Chrome or Edge over HTTPS')
  const port = await navigator.serial.requestPort()
  let reader
  let writer
  try {
    await port.open({ baudRate: 115200 })
    await port.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {})
    writer = port.writable.getWriter()
    reader = port.readable.getReader()
    const command = new TextEncoder().encode(`PROVISION ${JSON.stringify(payload)}\n`)
    let response = ''
    const deadline = Date.now() + 15000
    let nextWrite = 0
    while (Date.now() < deadline) {
      if (Date.now() >= nextWrite) {
        await writer.write(command)
        nextWrite = Date.now() + 1200
      }
      const read = await Promise.race([
        reader.read(),
        new Promise((resolve) => setTimeout(() => resolve({ timeout: true }), 250)),
      ])
      if (read.value) response += new TextDecoder().decode(read.value)
      if (response.includes('PROVISION-OK')) return
      const errorLine = response.match(/PROVISION-ERROR[^\r\n]*/)
      if (errorLine) throw new Error(errorLine[0])
    }
    throw new Error('The device did not acknowledge the preset. Let it finish booting and try again.')
  } finally {
    if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock() }
    if (writer) writer.releaseLock()
    await port.close().catch(() => {})
  }
}

function updateBatchProgress() {
  batchTotal = Math.max(1, Math.min(50, Number(document.querySelector('#batch-total').value) || 1))
  batchDone = Math.min(batchDone, batchTotal)
  document.querySelector('#batch-progress').textContent = `${batchDone} / ${batchTotal}`
  const button = document.querySelector('#mark-complete')
  button.textContent = batchDone >= batchTotal ? 'Batch complete' : batchDone ? 'Mark next device complete' : 'Mark this device complete'
  button.disabled = batchDone >= batchTotal || !manifestUrl
}

async function bridgeFetch(path, options = {}, baseUrl = activeBridge) {
  const bridgeToken = document.querySelector('#bridge-token')?.value ?? ''
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(bridgeToken ? { 'x-flasher-token': bridgeToken } : {}),
      ...(options.headers ?? {}),
    },
    signal: AbortSignal.timeout(options.timeout ?? 15000),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(payload.error || `Bridge request failed (${response.status})`)
  return payload
}

async function checkBridge() {
  for (const candidate of bridgeCandidates) {
    try {
      const health = await bridgeFetch('/api/health', { timeout: 1800 }, candidate)
      activeBridge = candidate
      const status = document.querySelector('#bridge-status')
      status.textContent = health.authRequired && !document.querySelector('#bridge-token').value
        ? 'Bridge token required'
        : 'Management bridge connected'
      status.classList.remove('offline')
      document.querySelector('#bridge-callout').classList.add('connected')
      return true
    } catch {
      // Try the localhost fallback when the hosted page has no same-origin API.
    }
  }
  return false
}

async function loadFleet() {
  if (!(await checkBridge())) {
    toast('Start the local bridge before discovering LAN devices.', 'error')
    return
  }
  const button = document.querySelector('#discover')
  button.disabled = true
  button.textContent = 'Discovering…'
  try {
    const result = await bridgeFetch('/api/devices', { timeout: 20000 })
    fleet = mergeFleet(fleet, result.devices)
    renderFleet()
    toast(`Found ${result.devices.length} responding device${result.devices.length === 1 ? '' : 's'}.`)
  } catch (error) {
    toast(error.message, 'error')
  } finally {
    button.disabled = false
    button.textContent = 'Discover devices'
  }
}

function mergeFleet(current, incoming) {
  const selected = new Map(current.map((item) => [item.address, item.selected]))
  const byAddress = new Map(current.map((item) => [item.address, item]))
  incoming.forEach((item) => byAddress.set(item.address, { ...byAddress.get(item.address), ...item, selected: selected.get(item.address) ?? true }))
  return [...byAddress.values()].sort((a, b) => a.address.localeCompare(b.address, undefined, { numeric: true }))
}

function renderFleet() {
  const body = document.querySelector('#fleet-body')
  if (!fleet.length) {
    body.innerHTML = '<div class="empty-state">No devices added yet.</div>'
  } else {
    body.innerHTML = fleet.map((item, index) => {
      const device = getDevice(item.deviceId)
      return `<label class="fleet-row">
        <input type="checkbox" data-fleet-index="${index}" ${item.selected ? 'checked' : ''} ${item.deviceId ? '' : 'disabled'} />
        <span class="fleet-device"><b>${escapeHtml(device?.name ?? item.status?.deviceName ?? 'Unknown device')}</b><small>${escapeHtml(item.status?.deviceId ?? item.name ?? '')}</small></span>
        <code>${escapeHtml(item.address)}</code>
        <span>${escapeHtml(item.status?.firmware ?? '—')}</span>
        <span class="connection ${item.status?.companionConnected ? 'good' : ''}">${item.status?.companionConnected ? 'Companion online' : 'Reachable'}</span>
        <span class="result ${item.resultKind ?? ''}">${escapeHtml(item.result ?? (item.deviceId ? 'Ready' : 'Unsupported'))}</span>
      </label>`
    }).join('')
    document.querySelectorAll('[data-fleet-index]').forEach((input) => input.addEventListener('change', () => {
      fleet[Number(input.dataset.fleetIndex)].selected = input.checked
      updateFleetSelection()
    }))
  }
  updateFleetSelection()
}

function updateFleetSelection() {
  const count = fleet.filter((item) => item.selected && item.deviceId).length
  document.querySelector('#selected-count').textContent = count
  document.querySelector('#update-selected').disabled = count === 0
}

async function addManual(address) {
  if (!(await checkBridge())) throw new Error('Local bridge is not running')
  const result = await bridgeFetch('/api/probe', { method: 'POST', body: JSON.stringify({ address }) })
  fleet = mergeFleet(fleet, [result.device])
  renderFleet()
}

async function updateSelected() {
  const targets = fleet.filter((item) => item.selected && item.deviceId)
  if (!targets.length) return
  if (!confirm(`Update ${targets.length} device${targets.length === 1 ? '' : 's'} one at a time? Do not remove power during an update.`)) return
  const button = document.querySelector('#update-selected')
  button.disabled = true
  const password = document.querySelector('#ota-password').value
  for (const target of targets) {
    target.result = 'Updating…'
    target.resultKind = 'working'
    renderFleet()
    try {
      const result = await bridgeFetch('/api/ota', {
        method: 'POST',
        body: JSON.stringify({ address: target.address, password }),
        timeout: 150000,
      })
      target.result = result.skipped ? result.message : `Installed ${result.release}`
      target.resultKind = 'success'
    } catch (error) {
      target.result = error.message
      target.resultKind = 'error'
    }
    renderFleet()
  }
  toast('Batch OTA run finished. Review each result before retrying failures.')
  button.disabled = false
}

document.querySelector('#variant-select').addEventListener('change', (event) => {
  selectedVariantId = event.target.value
  prepareManifest()
})
document.querySelector('#batch-total').addEventListener('input', () => { batchDone = 0; updateBatchProgress() })
document.querySelector('#mark-complete').addEventListener('click', () => { batchDone++; updateBatchProgress(); toast(batchDone >= batchTotal ? 'Batch complete.' : 'Connect the next device when ready.') })
document.querySelector('#apply-preset').addEventListener('click', async (event) => {
  event.currentTarget.disabled = true
  event.currentTarget.textContent = 'Waiting for device…'
  try { await applyPresetOverSerial(); toast('Optional settings saved to the device.') }
  catch (error) { toast(error.message, 'error') }
  finally { event.currentTarget.disabled = false; event.currentTarget.textContent = 'Connect & apply preset' }
})
document.querySelector('#discover').addEventListener('click', loadFleet)
document.querySelector('#manual-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const input = document.querySelector('#manual-ip')
  try { await addManual(input.value.trim()); input.value = ''; toast('Device added.') } catch (error) { toast(error.message, 'error') }
})
document.querySelector('#update-selected').addEventListener('click', updateSelected)
document.querySelector('#bridge-token').value = sessionStorage.getItem('flasherBridgeToken') ?? ''
document.querySelector('#bridge-token').addEventListener('input', (event) => {
  sessionStorage.setItem('flasherBridgeToken', event.target.value)
  checkBridge()
})
document.querySelector('#copy-command').addEventListener('click', async () => {
  await navigator.clipboard.writeText('git clone https://github.com/themusicnerd/companion-satellite-flasher.git && cd companion-satellite-flasher && npm install && npm start')
  toast('Local bridge command copied.')
})

const serialSupport = document.querySelector('#serial-support')
if ('serial' in navigator && window.isSecureContext) {
  serialSupport.textContent = 'Web Serial ready'
  serialSupport.classList.add('ready')
} else {
  serialSupport.textContent = 'Chrome or Edge required'
  serialSupport.classList.add('offline')
}

renderDeviceGrid()
selectDevice(selectedDeviceId)
updateBatchProgress()
checkBridge()
