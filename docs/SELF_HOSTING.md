# Self-hosting

There are two deployment modes. Choose the mode based on whether the server
needs to manage devices on its LAN.

## Static site: USB flashing only

Build the site and copy the contents of `dist/` to any static web root:

```bash
npm ci
npm run build
rsync -av --delete dist/ user@webserver:/var/www/flasher/
```

The site must use HTTPS for Web Serial, unless it is opened on `localhost`.
Static hosting provides USB factory flashing and the guided batch counter. It
cannot browse mDNS or upload OTA firmware by itself because those operations
need access to the device network.

## Full service: USB, discovery, and OTA

Run the Node bridge on a server attached to the same LAN or mDNS broadcast
domain as the satellites. The bridge serves the built site and its `/api`
endpoints from one origin.

### Native Node.js

```bash
git clone https://github.com/themusicnerd/companion-satellite-flasher.git
cd companion-satellite-flasher
npm ci
npm run build
export FLASHER_API_TOKEN="$(openssl rand -hex 24)"
node bridge/server.mjs
```

The default listener is `127.0.0.1:4173`, suitable for a reverse proxy on the
same server. Put the generated token into the dashboard's **Bridge API token**
field. It is retained only for the current browser tab.

### Docker Compose on Linux

Docker host networking allows multicast DNS to reach the bridge:

```bash
cp .env.example .env
sed -i "s/replace-with-a-long-random-token/$(openssl rand -hex 24)/" .env
docker compose up -d --build
```

The container listens on port `4173` using host networking. Restrict that port
with the server firewall and publish the application through an HTTPS reverse
proxy. Host networking is recommended for discovery on Linux; manual IP entry
still works in environments where containerized mDNS is unavailable.

## HTTPS reverse proxy

Web Serial requires a secure browser context. Example configurations are
provided for [Caddy](../deploy/Caddyfile.example) and
[nginx](../deploy/nginx.conf.example). They are preconfigured for
`https://cg1.swtv.com.au/companionflasher/`. Both examples strip the
`/companionflasher` prefix before proxying to the bridge; the frontend detects
the public base path and calls `/companionflasher/api` automatically.

For Caddy:

```bash
sudo cp deploy/Caddyfile.example /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

For nginx, copy the example into `sites-enabled`, verify it with `nginx -t`, and
reload nginx.

If another deployment uses a different subpath, replace `/companionflasher` in
the proxy configuration. Static assets use relative URLs and need no rebuild.

## Network requirements

- The server must be able to reach each device on TCP port `9999`.
- mDNS discovery uses UDP multicast and normally stays inside one broadcast
  domain. Use an mDNS reflector between VLANs, or add devices by IP.
- GitHub must be reachable so the server and browser can resolve and download
  the latest releases.
- Companion Satellite traffic itself uses TCP port `16622` to Companion.

## Security

- The bridge refuses to bind to a non-loopback address without
  `FLASHER_API_TOKEN`.
- Never expose an unprotected bridge to the public internet: it can initiate
  firmware changes on reachable devices.
- Prefer an additional authentication layer at the reverse proxy, such as
  Caddy `basic_auth`, an identity-aware proxy, or VPN access.
- Keep the bridge inside the managed device network and expose only the HTTPS
  reverse proxy.
- `FLASHER_ALLOWED_ORIGINS` can contain a comma-separated allowlist when a
  separately hosted frontend must call the bridge cross-origin. Same-origin
  full-service hosting does not need this setting.
