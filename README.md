# dumbdeck-hub

The central relay server for DumbDeck. It acts as the WebSocket broker between the button UI (phone/tablet) and the desktop listener, and serves the built button UI as static files.

## What it does

- Listens for WebSocket connections and groups clients into rooms (`button_ui`, `admin`, `desktop`)
- When a button is pressed on the UI, it broadcasts a `key_event` to the `desktop` room so the listener can simulate the keypress
- Serves the pre-built React UI from `./public/` over HTTP
- Persists button configuration in `config.json`
- Exposes a REST API for reading and updating configuration

## Architecture

```
Browser (phone/tablet)               Desktop App
  └── WebSocket ──────────────────── useSocket (button_ui room)
                        │
                   dumbdeck-hub
                   (this server)
                        │
  Admin Browser ────────┘──────────── useSocket (admin room)
  (config editing)
```

## Requirements

- Node.js 18+

## Setup

```bash
npm install
```

The button UI is pre-built and lives in `./public/`. To rebuild it after making UI changes:

```bash
npm run build:ui
```

This runs `cd ui && npm install && npm run build`, which outputs files into `./public/`.

## Running

```bash
# Production
npm start

# Development (auto-restarts on file changes)
npm run dev
```

The server starts on port `3000` and binds to `0.0.0.0` by default, so it is reachable from other devices on the same network.

```
HTTP  →  http://localhost:3000       (button UI)
WS    →  ws://localhost:3000
```

To override the port or host:

```bash
PORT=8080 npm start
HOST=127.0.0.1 npm start
```

## Button UI (mobile)

Open `http://<machine-ip>:3000` on any browser on the same Wi-Fi network. The UI connects to the hub using the same hostname it was served from, so no manual IP configuration is needed.

## Configuration

Buttons are stored in `config.json` in the same directory as `server.js`:

```json
{
  "buttons": {
    "button1": {
      "label": "Terminal",
      "key": "ctrl+alt+t",
      "description": "Open a terminal"
    }
  },
  "settings": {
    "debounceMs": 150,
    "allowRemoteConfig": true
  }
}
```

### Key format

Keys are `+`-separated strings. Supported modifiers and special keys:

| Token | Maps to |
|---|---|
| `ctrl` / `control` | Control / ^ |
| `shift` | Shift |
| `alt` / `option` | Alt / Option |
| `cmd` / `meta` / `super` / `win` | Command (macOS) / Win (Windows) / Super (Linux) |
| `f1` – `f20` | Function keys |
| `space`, `enter`, `escape`, `tab` | Navigation |
| `backspace`, `delete`, `home`, `end` | Editing |
| `up`, `down`, `left`, `right` | Arrow keys |
| `pageup`, `pagedown` | Page navigation |
| `volumeup`, `volumedown`, `volumemute` | Media volume |
| `playpause`, `medianext`, `mediaprev` | Media playback |
| Any single character | Unicode key (`a`, `1`, `/`, …) |

### `allowRemoteConfig`

When `true`, the admin panel and the `PUT /api/config` endpoint can update the configuration at runtime. Set to `false` to lock it down.

## REST API

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Returns `{ status: "ok", uptime: ... }` |
| `GET` | `/api/config` | Returns current button configuration |
| `PUT` | `/api/config` | Replaces the entire configuration (requires `allowRemoteConfig: true`) |

## WebSocket Protocol

All messages are JSON. Clients must join a room after connecting.

### Join a room

```json
{ "event": "join_room", "data": { "role": "button_ui" } }
```

Roles: `button_ui`, `admin`, `desktop`

### Trigger a key (button_ui / admin → hub)

```json
{ "event": "trigger_key", "data": { "buttonId": "button1" } }
```

Hub looks up the key combo from config and broadcasts `key_event` to all clients.

### Update config (admin → hub)

Single button:
```json
{ "event": "update_config", "data": { "buttonId": "button1", "key": "ctrl+shift+n", "label": "New Tab" } }
```

Replace all buttons:
```json
{ "event": "update_config", "data": { "buttons": { "button1": { ... } } } }
```

### Server-emitted events

| Event | Payload | When |
|---|---|---|
| `config_loaded` | Full config object | On connect |
| `config_updated` | Full config object | After any config change |
| `listener_status` | `{ connected: boolean }` | When the desktop listener connects/disconnects |
| `room_joined` | `{ role: string }` | Acknowledgement after joining a room |
| `trigger_key_ack` | `{ buttonId, key }` | After a key trigger is processed |
| `key_event` | `{ type: "key_event", key: "..." }` | Broadcast to all when a key is triggered |
| `error` | `{ message: string }` | On invalid messages |

## Building the UI

The `./ui` folder contains the React source for the button UI. It is built separately and the output goes into `./public/`.

```bash
# From the hub root
npm run build:ui

# Or manually
cd ui
npm install
npm run build
```

The UI automatically connects to the WebSocket using `window.location.host`, so it works regardless of which IP the hub is running on.
