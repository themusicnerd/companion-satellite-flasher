export const OWNER = 'themusicnerd'

export const DEVICES = [
  {
    id: 'nanoc6',
    name: 'M5NanoC6',
    shortName: 'NanoC6',
    repo: 'M5NanoC6-Companion-v4-Satellite',
    chipFamily: 'ESP32-C6',
    image: 'device-nanoc6.webp',
    description: 'One-button RGB tally and IR satellite',
    usbHint: 'Hold GPIO9 while connecting USB-C to enter download mode.',
    setupHint: 'After flashing, boot normally and hold the button for five seconds during the first minute.',
    variants: [
      { id: 'wifi', name: 'Wi-Fi', factoryPattern: '-factory\\.bin$', otaPattern: '-upgrade\\.bin$' },
    ],
  },
  {
    id: 'atommatrix',
    name: 'M5 Atom Matrix',
    shortName: 'Atom Matrix',
    repo: 'M5-AtomMatrix-Companion-v4-Satellite',
    chipFamily: 'ESP32',
    image: 'device-atommatrix.webp',
    description: '5×5 RGB matrix single-button satellite',
    usbHint: 'Connect the Atom Matrix with a USB data cable.',
    setupHint: 'For Wi-Fi setup, restart while holding the front button.',
    variants: [
      { id: 'wifi', name: 'Wi-Fi + RGB LED', factoryPattern: '-wifi-factory\\.bin$', otaPattern: '-wifi\\.ino\\.bin$' },
      { id: 'poe', name: 'Atomic PoE / W5500', factoryPattern: '-poe-factory\\.bin$', otaPattern: '-poe\\.ino\\.bin$' },
    ],
  },
  {
    id: 'atoms3',
    name: 'M5 AtomS3',
    shortName: 'AtomS3',
    repo: 'M5-AtomS3-Companion-v4-Satellite',
    chipFamily: 'ESP32-S3',
    image: 'device-atoms3.webp',
    description: 'Screen, text and bitmap Companion satellite',
    usbHint: 'Connect with a USB data cable; hold BOOT only if automatic flashing cannot connect.',
    setupHint: 'Hold the front button during boot and choose Boot: WiFi AP.',
    variants: [
      { id: 'wifi', name: 'Wi-Fi + RGB LED', factoryPattern: '-wifi-factory\\.bin$', otaPattern: '-wifi\\.ino\\.bin$' },
      { id: 'poe', name: 'Atomic PoE / W5500', factoryPattern: '-poe-factory\\.bin$', otaPattern: '-poe\\.ino\\.bin$' },
    ],
  },
  {
    id: 'stickc',
    name: 'M5StickC / Plus',
    shortName: 'M5StickC',
    repo: 'M5StickC-Companion-v4-Satellite',
    chipFamily: 'ESP32',
    image: 'device-stickc.webp',
    description: 'Pocket-sized text and bitmap satellite',
    usbHint: 'Connect the Stick with a USB data cable and power it on.',
    setupHint: 'Double-click the side/power button (BtnB) to open Wi-Fi setup.',
    variants: [
      { id: 'wifi', name: 'Wi-Fi', factoryPattern: '-factory\\.bin$', otaPattern: 'Satellite\\.ino\\.bin$' },
    ],
  },
  {
    id: 'ledmatrix',
    name: 'LED Matrix Clock',
    shortName: 'LEDMatrix',
    repo: 'LEDMatrixClock-Companion-v4-Satellite',
    chipFamily: 'ESP8266',
    image: 'device-ledmatrix.webp',
    description: '32×8 MAX7219 text and tally display',
    usbHint: 'Use a USB data cable. Hold DOWNLOAD while resetting if the serial flasher cannot connect.',
    setupHint: 'After boot, hold DOWNLOAD for two seconds and choose WIFI AP.',
    variants: [
      { id: 'wifi', name: 'Wi-Fi', factoryPattern: '-factory\\.bin$', otaPattern: 'Satellite\\.ino\\.bin$' },
    ],
  },
]

export function getDevice(deviceId) {
  return DEVICES.find((device) => device.id === deviceId)
}

export function getVariant(device, variantId) {
  return device?.variants.find((variant) => variant.id === variantId) ?? device?.variants[0]
}

export function findReleaseAsset(release, device, variant, kind) {
  const pattern = new RegExp(kind === 'factory' ? variant.factoryPattern : variant.otaPattern, 'i')
  return release?.assets?.find((asset) => pattern.test(asset.name)) ?? null
}

export function classifyStatus(status) {
  const text = JSON.stringify(status ?? {}).toLowerCase()
  if (text.includes('m5nanoc6') || text.includes('nano-c6')) return 'nanoc6'
  if (text.includes('atoms3') || text.includes('atom s3')) return 'atoms3'
  if (text.includes('atommatrix') || text.includes('atom matrix')) return 'atommatrix'
  if (text.includes('m5stick')) return 'stickc'
  if (text.includes('ledmatrix') || text.includes('led matrix')) return 'ledmatrix'
  return null
}

export function inferVariant(status, device) {
  if (!device || device.variants.length === 1) return device?.variants[0]?.id ?? 'wifi'
  const network = String(status?.network ?? status?.networkType ?? '').toLowerCase()
  return network.includes('ethernet') || network.includes('poe') || network.includes('w5500') ? 'poe' : 'wifi'
}

export function getPageBasePath(pathname) {
  if (!pathname || pathname === '/') return ''
  if (pathname.endsWith('/')) return pathname.slice(0, -1)
  const finalSegment = pathname.slice(pathname.lastIndexOf('/') + 1)
  return finalSegment.includes('.') ? pathname.slice(0, pathname.lastIndexOf('/')) : pathname
}
