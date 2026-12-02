#!/usr/bin/env node
// Brygga mellan inventeringsappen och HauHau.
// Standard: lyssnar på alla interfaces (LAN-telefon). Sätt BUSSEN5_BRIDGE_HOST=127.0.0.1 för endast localhost.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { homedir, networkInterfaces } from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.BUSSEN5_BRIDGE_PORT ?? 5175)
const HOST = process.env.BUSSEN5_BRIDGE_HOST ?? '0.0.0.0'
const HOME = homedir()
const PROGRESS_FILE = path.join(HOME, '.hauhau', 'bussen5', 'progress.json')
const BUSSEN5_BIN = process.env.BUSSEN5_BIN ?? path.join(HOME, '.local', 'bin', 'bussen5')
const MAX_BODY = 1_000_000
const MAX_PROMPT = 2000
const ASK_TIMEOUT_MS = 280_000
const APP_PORTS = new Set(['5173', '4173'])
const STATUSES = new Set(['ej_besokt', 'ok', 'anmarkning', 'akut', 'ej_patraffat'])
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[ -/]*[@-~]`, 'g')

let askBusy = false

function isPrivateHostname(host) {
  if (!host) return false
  const h = host.toLowerCase()
  if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1') return true
  // IPv4 private / link-local
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(h)) return true
  // Common .local mDNS name on LAN
  if (h.endsWith('.local')) return true
  return false
}

function isAllowedOrigin(origin) {
  if (!origin) return true
  try {
    const u = new URL(origin)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
    if (!APP_PORTS.has(u.port || (u.protocol === 'https:' ? '443' : '80'))) return false
    return isPrivateHostname(u.hostname)
  } catch {
    return false
  }
}

function lanUrls() {
  const urls = [`http://127.0.0.1:${PORT}`]
  for (const list of Object.values(networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family !== 'IPv4' || net.internal) continue
      if (isPrivateHostname(net.address)) urls.push(`http://${net.address}:${PORT}`)
    }
  }
  return urls
}

function safeArg(text) {
  return text.startsWith('-') ? `Notering: ${text}` : text
}

function emptyProgress() {
  return { manualDone: {}, objects: {}, counts: {}, visits: [], lastStep: '', updatedAt: '' }
}

async function readProgress() {
  try {
    const parsed = JSON.parse(await readFile(PROGRESS_FILE, 'utf8'))
    return { ...emptyProgress(), ...parsed }
  } catch {
    return emptyProgress()
  }
}

async function writeProgress(progress) {
  await mkdir(path.dirname(PROGRESS_FILE), { recursive: true })
  const tmp = `${PROGRESS_FILE}.tmp-${process.pid}`
  await writeFile(tmp, `${JSON.stringify(progress, null, 2)}\n`, 'utf8')
  await rename(tmp, PROGRESS_FILE)
}

function sanitizeState(body) {
  const manualDone = {}
  for (const [id, mark] of Object.entries(body.manualDone ?? {})) {
    if (!/^s\d+[\w-]*$/.test(id) || typeof mark !== 'object' || mark === null) continue
    manualDone[id] = {
      at: String(mark.at ?? '').slice(0, 10),
      note: String(mark.note ?? '').slice(0, 500),
      by: String(mark.by ?? 'bussen5-app').slice(0, 40),
    }
  }
  const objects = {}
  for (const [id, o] of Object.entries(body.objects ?? {})) {
    if (typeof o !== 'object' || o === null || !STATUSES.has(o.status)) continue
    objects[String(id).slice(0, 80)] = {
      status: o.status,
      photos: Number.isFinite(o.photos) ? Math.max(0, Math.trunc(o.photos)) : 0,
    }
  }
  const counts = {}
  for (const [module, c] of Object.entries(body.counts ?? {})) {
    if (typeof c !== 'object' || c === null) continue
    counts[String(module).slice(0, 20)] = {
      total: Math.max(0, Math.trunc(Number(c.total) || 0)),
      visited: Math.max(0, Math.trunc(Number(c.visited) || 0)),
    }
  }
  return { manualDone, objects, counts, lastStep: String(body.lastStep ?? '').slice(0, 60) }
}

function run(args, timeoutMs) {
  return new Promise((resolve) => {
    if (!existsSync(BUSSEN5_BIN)) {
      resolve({ ok: false, output: `hittar inte ${BUSSEN5_BIN}` })
      return
    }
    const child = spawn(BUSSEN5_BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    const collect = (chunk) => {
      output += chunk.toString('utf8')
      if (output.length > 200_000) output = output.slice(-200_000)
    }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    const timer = setTimeout(() => child.kill('SIGTERM'), timeoutMs)
    child.on('error', (err) => {
      clearTimeout(timer)
      resolve({ ok: false, output: err.message })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ ok: code === 0, output: output.replace(ANSI, '').trim() })
    })
  })
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY) {
        reject(new Error('för stor förfrågan'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
      } catch {
        reject(new Error('ogiltig JSON'))
      }
    })
    req.on('error', reject)
  })
}

function send(res, status, payload, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' }
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers.Vary = 'Origin'
  }
  res.writeHead(status, headers)
  res.end(JSON.stringify(payload))
}

async function handleState(body) {
  const incoming = sanitizeState(body)
  const current = await readProgress()
  const newlyDone = Object.keys(incoming.manualDone).filter((id) => !current.manualDone[id])
  await writeProgress({
    ...current,
    manualDone: incoming.manualDone,
    objects: incoming.objects,
    counts: incoming.counts,
    lastStep: incoming.lastStep || current.lastStep,
    updatedAt: new Date().toISOString(),
  })
  const remembered = []
  for (const id of newlyDone) {
    const note = incoming.manualDone[id].note
    const result = await run(['klar', id, ...(note ? [safeArg(note)] : [])], 60_000)
    remembered.push({ id, ok: result.ok })
  }
  return { ok: true, remembered }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  if (origin && !isAllowedOrigin(origin)) {
    send(res, 403, { ok: false, error: 'origin ej tillåten' }, undefined)
    return
  }
  if (req.method === 'OPTIONS') {
    const headers = {
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    }
    if (origin && isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin
    res.writeHead(204, headers)
    res.end()
    return
  }
  try {
    const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`)
    if (req.method === 'GET' && url.pathname === '/health') {
      send(res, 200, { ok: true, progressFile: PROGRESS_FILE }, origin)
    } else if (req.method === 'GET' && url.pathname === '/progress') {
      send(res, 200, await readProgress(), origin)
    } else if (req.method === 'POST' && url.pathname === '/state') {
      send(res, 200, await handleState(await readBody(req)), origin)
    } else if (req.method === 'POST' && url.pathname === '/visit') {
      const body = await readBody(req)
      const note = String(body.note ?? '').slice(0, 300)
      send(res, 200, await run(['besok', ...(note ? [safeArg(note)] : [])], 60_000), origin)
    } else if (req.method === 'POST' && url.pathname === '/ask') {
      const body = await readBody(req)
      const prompt = String(body.prompt ?? '').trim()
      if (!prompt || prompt.length > MAX_PROMPT) {
        send(res, 400, { ok: false, output: `fråga 1-${MAX_PROMPT} tecken` }, origin)
      } else if (askBusy) {
        send(res, 429, { ok: false, output: 'HauHau svarar redan på en fråga, vänta' }, origin)
      } else {
        askBusy = true
        try {
          send(res, 200, await run(['fraga', safeArg(prompt)], ASK_TIMEOUT_MS), origin)
        } finally {
          askBusy = false
        }
      }
    } else {
      send(res, 404, { ok: false, error: 'okänd väg' }, origin)
    }
  } catch (err) {
    send(res, 400, { ok: false, error: err instanceof Error ? err.message : 'fel' }, origin)
  }
})

server.listen(PORT, HOST, () => {
  console.log(`HauHau-brygga bind ${HOST}:${PORT} (framsteg: ${PROGRESS_FILE})`)
  for (const url of lanUrls()) console.log(`  ${url}`)
  console.log('CORS: http(s) från privat LAN-IP / localhost på port 5173 eller 4173')
})
