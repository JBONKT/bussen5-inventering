import rawSteps from '../data/guide-steps.json'
import type { InventoryObject, ModuleId } from '../types'

export type GuideLink =
  | { view: 'home' }
  | { view: 'edit'; objekt: string }
  | { view: 'list'; module: ModuleId }
  | { view: 'gaps' }
  | { view: 'export' }

export interface GuideStep {
  id: string
  fas: string
  titel: string
  tid: string
  prio?: number
  manual?: boolean
  mal: string
  gor: string[]
  foto: string[]
  spara: string[]
  fahg: string
  appIds: string[]
  appModule?: ModuleId
  appLink: GuideLink
  oppet: string[]
}

export interface GuideStepFile {
  version: number
  projekt: string
  steps: GuideStep[]
}

export interface ManualMark {
  at: string
  note: string
  by: string
}

export interface GuideState {
  manualDone: Record<string, ManualMark>
  lastStepId: string
  lastOpenedAt: string
}

export interface StepStatus {
  done: boolean
  why: string
}

export interface ProgressPayload {
  manualDone: Record<string, ManualMark>
  objects: Record<string, { status: string; photos: number }>
  counts: Record<string, { total: number; visited: number }>
  lastStep: string
}

export interface BridgeProgress {
  manualDone?: Record<string, ManualMark>
  lastStep?: string
  visits?: { date: string; note: string }[]
  updatedAt?: string
}

export const GUIDE_FILE = rawSteps as GuideStepFile
export const GUIDE_STEPS: GuideStep[] = GUIDE_FILE.steps

const GUIDE_KEY = 'bussen5-guide-v1'
const BRIDGE_PORT = 5175

/** Same host as the page (LAN IP on phone) so the bridge is reachable off-localhost. */
function bridgeBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_BRIDGE_URL as string | undefined
  if (fromEnv?.trim()) return fromEnv.replace(/\/$/, '')
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return `http://${window.location.hostname}:${BRIDGE_PORT}`
  }
  return `http://127.0.0.1:${BRIDGE_PORT}`
}

export function loadGuideState(): GuideState {
  const empty: GuideState = { manualDone: {}, lastStepId: '', lastOpenedAt: '' }
  try {
    const raw = localStorage.getItem(GUIDE_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw) as Partial<GuideState>
    return {
      manualDone: parsed.manualDone && typeof parsed.manualDone === 'object' ? parsed.manualDone : {},
      lastStepId: typeof parsed.lastStepId === 'string' ? parsed.lastStepId : '',
      lastOpenedAt: typeof parsed.lastOpenedAt === 'string' ? parsed.lastOpenedAt : '',
    }
  } catch {
    return empty
  }
}

export function newMark(note: string): ManualMark {
  return { at: new Date().toISOString().slice(0, 10), note, by: 'bussen5-app' }
}

export function saveGuideState(state: GuideState): void {
  localStorage.setItem(GUIDE_KEY, JSON.stringify(state))
}

export function stepStatus(step: GuideStep, objects: InventoryObject[], state: GuideState): StepStatus {
  if (state.manualDone[step.id]) return { done: true, why: 'markerad klar' }
  if (step.manual) return { done: false, why: '' }
  if (step.appIds.length > 0) {
    const seen = step.appIds.filter((id) => {
      const o = objects.find((x) => x.inventarieId === id)
      return o !== undefined && o.status !== 'ej_besokt'
    })
    if (seen.length === step.appIds.length) {
      return { done: true, why: `alla ${step.appIds.length} objekt besökta` }
    }
    return { done: false, why: `${seen.length}/${step.appIds.length} objekt besökta` }
  }
  if (step.appModule) {
    const scope = objects.filter((o) => o.module === step.appModule)
    const visited = scope.filter((o) => o.status !== 'ej_besokt').length
    if (scope.length > 0) {
      return { done: visited >= scope.length, why: `${visited}/${scope.length} objekt besökta` }
    }
  }
  return { done: false, why: '' }
}

export function allStatuses(objects: InventoryObject[], state: GuideState): StepStatus[] {
  return GUIDE_STEPS.map((s) => stepStatus(s, objects, state))
}

export function nextOpenIndex(statuses: StepStatus[]): number {
  return statuses.findIndex((s) => !s.done)
}

export function buildProgressPayload(objects: InventoryObject[], state: GuideState): ProgressPayload {
  const payloadObjects: ProgressPayload['objects'] = {}
  const counts: ProgressPayload['counts'] = {}
  for (const o of objects) {
    if (o.inventarieId) {
      payloadObjects[o.inventarieId] = { status: o.status, photos: o.photoIds.length }
    }
    const c = counts[o.module] ?? { total: 0, visited: 0 }
    c.total += 1
    if (o.status !== 'ej_besokt') c.visited += 1
    counts[o.module] = c
  }
  return {
    manualDone: state.manualDone,
    objects: payloadObjects,
    counts,
    lastStep: state.lastStepId,
  }
}

export function hauhauPrompt(step: GuideStep, number: number): string {
  return `Bussen 5, steg ${number} (${step.id}): ${step.titel}. Gå igenom steget med mig.`
}

export function askCommand(prompt: string): string {
  return `bussen5 fraga "${prompt.replace(/"/g, '\\"')}"`
}

export const START_COMMANDS = {
  start: 'bussen5 start',
  resume: 'bussen5 start --resume',
  status: 'bussen5 status',
  next: 'bussen5 next',
  hauhau: 'hauhau',
} as const

async function bridgeFetch<T>(path: string, init?: RequestInit, timeoutMs = 4000): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${bridgeBaseUrl()}${path}`, { ...init, signal: ctrl.signal })
    if (!res.ok) throw new Error(`bryggan svarade ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

export async function bridgeHealth(): Promise<boolean> {
  try {
    await bridgeFetch<{ ok: boolean }>('/health', undefined, 1500)
    return true
  } catch {
    return false
  }
}

export function bridgePull(): Promise<BridgeProgress> {
  return bridgeFetch<BridgeProgress>('/progress')
}

export function bridgePush(payload: ProgressPayload): Promise<{ ok: boolean }> {
  return bridgeFetch<{ ok: boolean }>('/state', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function bridgeVisit(note: string): Promise<{ ok: boolean; output: string }> {
  return bridgeFetch<{ ok: boolean; output: string }>(
    '/visit',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    },
    30000,
  )
}

export function bridgeAsk(prompt: string): Promise<{ ok: boolean; output: string }> {
  return bridgeFetch<{ ok: boolean; output: string }>(
    '/ask',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    },
    300000,
  )
}

export function mergeManualDone(
  local: Record<string, ManualMark>,
  remote: Record<string, ManualMark> | undefined,
): { merged: Record<string, ManualMark>; changed: boolean } {
  const merged = { ...local }
  let changed = false
  for (const [id, mark] of Object.entries(remote ?? {})) {
    if (!merged[id] && GUIDE_STEPS.some((s) => s.id === id)) {
      merged[id] = mark
      changed = true
    }
  }
  return { merged, changed }
}
