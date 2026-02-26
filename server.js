import Fastify from 'fastify'
import fastifyStatic from '@fastify/static'
import fastifyCors from '@fastify/cors'
import { WebSocketServer } from 'ws'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

const HOST = process.env.HOST ?? '0.0.0.0'
const PORT = parseInt(process.env.PORT ?? '3000', 10)
const CONFIG_PATH = join(__dirname, 'config.json')
const PUBLIC_PATH = join(__dirname, 'public')

// ── Config helpers ─────────────────────────────────────────────────────────────

function loadConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'))
  } catch {
    console.error('[config] Failed to load config.json, using empty config.')
    return { buttons: {}, settings: { debounceMs: 150, allowRemoteConfig: true } }
  }
}

function saveConfig(data) {
  writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2), 'utf-8')
}

/** Returns the required admin token, or null if auth is disabled. */
function getAdminToken() {
  const token = loadConfig().settings?.adminToken
  return token && typeof token === 'string' && token.trim() !== '' ? token.trim() : null
}

// ── Client registry ────────────────────────────────────────────────────────────
// role → Set<WebSocket>
const rooms = { desktop: new Set(), button_ui: new Set(), admin: new Set() }

function broadcast(roleOrAll, message) {
  const raw = JSON.stringify(message)
  if (roleOrAll === 'all') {
    // Send to every connected client regardless of room membership
    for (const ws of wss.clients) safeSend(ws, raw)
  } else {
    for (const ws of rooms[roleOrAll] ?? []) safeSend(ws, raw)
  }
}

function safeSend(ws, raw) {
  if (ws.readyState === ws.OPEN) ws.send(raw)
}

// ── Fastify ────────────────────────────────────────────────────────────────────

const app = Fastify({ logger: { level: 'info' } })

await app.register(fastifyCors, {
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
})

await app.register(fastifyStatic, {
  root: PUBLIC_PATH,
  prefix: '/',
})

app.get('/health', async () => ({ status: 'ok', uptime: process.uptime() }))

app.get('/api/config', async () => loadConfig())

app.put('/api/config', async (request, reply) => {
  const config = loadConfig()
  if (!config.settings?.allowRemoteConfig) {
    return reply.code(403).send({ error: 'Remote config updates are disabled.' })
  }
  const body = request.body
  if (!body || typeof body !== 'object') {
    return reply.code(400).send({ error: 'Invalid request body.' })
  }
  saveConfig(body)
  broadcast('all', { event: 'config_updated', data: body })
  return { ok: true, config: body }
})

// ── WebSocket (raw ws) ─────────────────────────────────────────────────────────

await app.ready()

const wss = new WebSocketServer({ server: app.server })

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress
  let clientRole = 'unknown'
  let clientId = Math.random().toString(36).slice(2, 8)
  let isAdmin = false

  console.info(`[ws] connected  id=${clientId}  ip=${ip}`)

  // Send current config on connect
  safeSend(ws, JSON.stringify({ event: 'config_loaded', data: loadConfig() }))

  // Send current listener presence so the UI is correct immediately
  safeSend(ws, JSON.stringify({ event: 'listener_status', data: { connected: rooms.desktop.size > 0 } }))

  ws.on('message', (raw) => {
    let msg
    try {
      msg = JSON.parse(raw)
    } catch {
      safeSend(ws, JSON.stringify({ event: 'error', data: { message: 'Invalid JSON' } }))
      return
    }

    const { event, data = {} } = msg

    // ── join_room ──────────────────────────────────────────────────────────────
    if (event === 'join_room') {
      const { role, token } = data
      if (role && rooms[role]) {
        // Admin room requires a valid token (if one is configured)
        if (role === 'admin') {
          const required = getAdminToken()
          if (required && token !== required) {
            console.warn(`[ws] id=${clientId} rejected from admin room — invalid token`)
            safeSend(ws, JSON.stringify({ event: 'auth_error', data: { message: 'Invalid admin token.' } }))
            return
          }
          isAdmin = true
        }
        // Remove from previous room
        for (const room of Object.values(rooms)) room.delete(ws)
        clientRole = role
        rooms[role].add(ws)
        console.info(`[ws] id=${clientId} joined room "${role}"`)
        safeSend(ws, JSON.stringify({ event: 'room_joined', data: { role } }))
        if (role === 'desktop') {
          broadcast('button_ui', { event: 'listener_status', data: { connected: true } })
          broadcast('admin', { event: 'listener_status', data: { connected: true } })
        }
      }
      return
    }

    // ── trigger_key ───────────────────────────────────────────────────────────
    // Payload: { event: "trigger_key", data: { buttonId: "button1" } }
    // Flow:    Button UI → Hub → Desktop App
    if (event === 'trigger_key') {
      const { buttonId } = data
      if (!buttonId || typeof buttonId !== 'string') {
        safeSend(ws, JSON.stringify({ event: 'error', data: { message: 'trigger_key: buttonId is required.' } }))
        return
      }

      const config = loadConfig()
      const buttonCfg = config.buttons?.[buttonId]

      if (!buttonCfg) {
        safeSend(ws, JSON.stringify({ event: 'error', data: { message: `trigger_key: unknown buttonId "${buttonId}"` } }))
        return
      }

      console.info(`[trigger_key] buttonId=${buttonId}  key=${buttonCfg.key}`)

      // Listener expects: { "type": "key_event", "key": "ctrl+alt+t" }
      broadcast('all', { type: 'key_event', key: buttonCfg.key })
      safeSend(ws, JSON.stringify({ event: 'trigger_key_ack', data: { buttonId, key: buttonCfg.key } }))
      return
    }

    // ── update_config ─────────────────────────────────────────────────────────
    // Payload: { event: "update_config", data: { buttonId: "button1", key: "ctrl+shift+n" } }
    //      OR: { event: "update_config", data: { buttons: { ... } } }
    if (event === 'update_config') {
      if (!isAdmin) {
        safeSend(ws, JSON.stringify({ event: 'error', data: { message: 'update_config: admin access required.' } }))
        return
      }

      const config = loadConfig()

      if (!config.settings?.allowRemoteConfig) {
        safeSend(ws, JSON.stringify({ event: 'error', data: { message: 'update_config: remote updates are disabled.' } }))
        return
      }

      if (data.buttons && typeof data.buttons === 'object') {
        config.buttons = data.buttons
        if (data.grid && typeof data.grid === 'object') {
          config.grid = data.grid
        }
      } else if (data.buttonId && data.key) {
        const { buttonId, key, label, description } = data
        config.buttons[buttonId] = {
          ...(config.buttons[buttonId] ?? {}),
          key,
          ...(label !== undefined && { label }),
          ...(description !== undefined && { description }),
        }
      } else {
        safeSend(ws, JSON.stringify({ event: 'error', data: { message: 'update_config: provide buttonId+key or buttons object.' } }))
        return
      }

      saveConfig(config)
      console.info('[update_config] config saved, broadcasting config_updated')
      broadcast('all', { event: 'config_updated', data: config })
      return
    }

    safeSend(ws, JSON.stringify({ event: 'error', data: { message: `Unknown event: "${event}"` } }))
  })

  ws.on('close', (code, reason) => {
    for (const room of Object.values(rooms)) room.delete(ws)
    console.info(`[ws] disconnected  id=${clientId}  code=${code}`)
    if (clientRole === 'desktop') {
      broadcast('button_ui', { event: 'listener_status', data: { connected: false } })
    }
  })

  ws.on('error', (err) => {
    console.error(`[ws] error  id=${clientId}  err=${err.message}`)
  })
})

// ── Start ──────────────────────────────────────────────────────────────────────

await app.listen({ port: PORT, host: HOST })

const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST
console.info(`\n🟢  DumbDeck Hub is running`)
console.info(`    HTTP  →  http://${displayHost}:${PORT}`)
console.info(`    WS    →  ws://${displayHost}:${PORT}`)
console.info(`    Static files served from ./public/\n`)
