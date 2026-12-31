# Companion Satellite Flasher

A guided browser installer and local fleet updater for Adrian Davis's M5 and
LEDMatrix Bitfocus Companion satellite firmware.

Use the [hosted site](https://themusicnerd.github.io/companion-satellite-flasher/),
or follow the [self-hosting guide](docs/SELF_HOSTING.md) for static web hosting,
Docker Compose, native Node.js, Caddy, and nginx deployments.

The self-hosted configuration supports deployment at
`https://cg1.swtv.com.au/companionflasher/`, including same-origin fleet API
requests through that subpath.

Supported hardware:

- M5NanoC6
- M5 Atom Matrix (Wi-Fi or Atomic PoE/W5500)
- M5 AtomS3 (Wi-Fi or Atomic PoE/W5500)
- M5StickC / Plus
- ESP8266 LED Matrix Clock

## USB installation

The GitHub Pages site uses [ESP Web Tools](https://github.com/esphome/esp-web-tools)
and the GitHub Releases API. It resolves the latest release when a device and
network variant are selected, then flashes the matching merged factory image at
offset zero.

Use desktop Chrome or Edge on an HTTPS or localhost page. Each physical device
must be selected by the user in the browser's serial-port dialog; Web Serial does
not permit unattended multi-device access. The batch counter provides a guided
repeat workflow without pretending that browser permission can be automated.

### Optional batch preset

After each install, the page can apply an optional preset over Web Serial:
Wi-Fi SSID/password, Companion IP/port, and a friendly device name. Blank
fields are omitted and do not overwrite stored values. Entering an SSID with a
blank password intentionally selects an open Wi-Fi network.

Click **Connect & apply preset** and select the same USB device again. Supported
firmware acknowledges the write with `PROVISION-OK`. A factory erase removes
the old settings before firmware starts, so erased values cannot be retained;
supply a preset or use the device Wi-Fi portal. OTA and non-erasing installs
keep settings unless a supplied field replaces them.

## LAN discovery and batch OTA

LAN management is provided by a localhost-only Node bridge. This is necessary
because a hosted browser page cannot browse mDNS and HTTPS pages are restricted
from sending firmware to private HTTP devices.

```bash
git clone https://github.com/themusicnerd/companion-satellite-flasher.git
cd companion-satellite-flasher
npm install
npm start
```

Open `http://127.0.0.1:4173`. The bridge:

1. Browses `_companion-satellite._tcp` with mDNS.
2. Allows a manual IP or hostname when discovery cannot cross a VLAN.
3. Reads `/api/status` and verifies the device family.
4. Resolves the matching latest release and network variant.
5. Skips a device when its installed version is equal to or newer than the
   latest published release, preventing accidental downgrades.
6. Uploads only the application/upgrade image to `/update`, one device at a
   time, and reports each result.

The bridge listens only on `127.0.0.1` by default. Set `FLASHER_HOST` and
`FLASHER_PORT` only when you understand the network exposure implications. A
non-loopback listener requires `FLASHER_API_TOKEN`.

## Self-hosting

- **Static files:** run `npm run build` and publish `dist/`. USB flashing works;
  LAN discovery and OTA require a bridge elsewhere.
- **Full service:** run the Node bridge on the device LAN and reverse-proxy it
  with HTTPS. The frontend automatically prefers a same-origin `/api` before
  trying the localhost bridge.
- **Docker:** `compose.yml` uses host networking on Linux so mDNS discovery can
  work from the container.

See [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) for complete commands and
security guidance.

## Development

```bash
npm install
npm test
npm run dev
```

Build the static site with `npm run build`. Run `npm start` to build and serve
the site together with discovery and OTA support.

## Safety

- Verify the selected model and Wi-Fi/PoE variant before a factory flash.
- Do not disconnect power while writing flash or uploading an OTA image.
- Factory images are used only for Web Serial installation.
- OTA always uses the repository's application/upgrade image.
- Devices protected with an update password use HTTP Basic authentication with
  username `admin`; the password is sent only to the localhost bridge and is
  not stored.

This project is not affiliated with Bitfocus, M5Stack, Espressif, or ESPHome.
