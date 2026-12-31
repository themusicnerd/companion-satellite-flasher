import assert from 'node:assert/strict'
import test from 'node:test'
import { DEVICES, classifyStatus, findReleaseAsset, getPageBasePath, getVariant, inferVariant } from '../shared/catalog.mjs'
import { compareVersions } from '../bridge/core.mjs'

test('classifies every supported status family', () => {
  assert.equal(classifyStatus({ deviceName: 'M5NanoC6' }), 'nanoc6')
  assert.equal(classifyStatus({ deviceName: 'M5 AtomS3' }), 'atoms3')
  assert.equal(classifyStatus({ deviceName: 'M5 Atom Matrix' }), 'atommatrix')
  assert.equal(classifyStatus({ deviceName: 'M5StickC' }), 'stickc')
  assert.equal(classifyStatus({ deviceName: 'LED Matrix' }), 'ledmatrix')
})

test('selects factory and OTA assets without crossing network variants', () => {
  const device = DEVICES.find((item) => item.id === 'atoms3')
  const release = { assets: [
    { name: 'M5-AtomS3-Companion-v4-Satellite-wifi-factory.bin' },
    { name: 'M5-AtomS3-Companion-v4-Satellite-wifi.ino.bin' },
    { name: 'M5-AtomS3-Companion-v4-Satellite-poe-factory.bin' },
    { name: 'M5-AtomS3-Companion-v4-Satellite-poe.ino.bin' },
  ] }
  const wifi = getVariant(device, 'wifi')
  const poe = getVariant(device, 'poe')
  assert.match(findReleaseAsset(release, device, wifi, 'factory').name, /wifi-factory/)
  assert.match(findReleaseAsset(release, device, wifi, 'ota').name, /wifi\.ino/)
  assert.match(findReleaseAsset(release, device, poe, 'factory').name, /poe-factory/)
  assert.match(findReleaseAsset(release, device, poe, 'ota').name, /poe\.ino/)
})

test('infers PoE only from wired status', () => {
  const device = DEVICES.find((item) => item.id === 'atommatrix')
  assert.equal(inferVariant({ network: 'wifi' }, device), 'wifi')
  assert.equal(inferVariant({ network: 'Atomic PoE / W5500' }, device), 'poe')
})

test('prevents current-firmware downgrades', () => {
  assert.equal(compareVersions('0.1.7', 'v0.1.6'), 1)
  assert.equal(compareVersions('v1.3.11', '1.3.11'), 0)
  assert.equal(compareVersions('1.3.0', 'v1.3.1'), -1)
})

test('derives same-origin API bases for root and subpath hosting', () => {
  assert.equal(getPageBasePath('/'), '')
  assert.equal(getPageBasePath('/companionflasher/'), '/companionflasher')
  assert.equal(getPageBasePath('/companionflasher'), '/companionflasher')
  assert.equal(getPageBasePath('/companionflasher/index.html'), '/companionflasher')
})
