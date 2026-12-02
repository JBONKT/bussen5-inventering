import { useCallback, useEffect, useRef, useState } from 'react'
import type { InventoryObject } from '../types'
import {
  bridgeHealth,
  bridgePull,
  bridgePush,
  buildProgressPayload,
  mergeManualDone,
  saveGuideState,
  type GuideState,
} from './guide'

export interface BridgeSync {
  online: boolean
  lastSync: string
  error: string
  syncNow: () => Promise<void>
}

const HEALTH_INTERVAL_MS = 20000
const PUSH_DEBOUNCE_MS = 600

export function useBridgeSync(
  objects: InventoryObject[],
  guide: GuideState,
  setGuide: (next: GuideState) => void,
): BridgeSync {
  const [online, setOnline] = useState(false)
  const [lastSync, setLastSync] = useState('')
  const [error, setError] = useState('')
  const pulled = useRef(false)
  const latest = useRef({ objects, guide })
  useEffect(() => {
    latest.current = { objects, guide }
  }, [objects, guide])

  const pullAndMerge = useCallback(async () => {
    const remote = await bridgePull()
    const { merged, changed } = mergeManualDone(latest.current.guide.manualDone, remote.manualDone)
    if (changed) {
      const next = { ...latest.current.guide, manualDone: merged }
      saveGuideState(next)
      setGuide(next)
      latest.current = { ...latest.current, guide: next }
    }
    pulled.current = true
  }, [setGuide])

  const push = useCallback(async () => {
    const { objects: o, guide: g } = latest.current
    await bridgePush(buildProgressPayload(o, g))
    setLastSync(new Date().toLocaleTimeString('sv-SE'))
    setError('')
  }, [])

  const syncNow = useCallback(async () => {
    try {
      const up = await bridgeHealth()
      setOnline(up)
      if (!up) {
        setError('Bryggan svarar inte (kör npm run bridge på Macen)')
        return
      }
      await pullAndMerge()
      await push()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Synk misslyckades')
    }
  }, [pullAndMerge, push])

  useEffect(() => {
    let cancelled = false
    async function check() {
      const up = await bridgeHealth()
      if (cancelled) return
      setOnline(up)
      if (up && !pulled.current) {
        try {
          await pullAndMerge()
          await push()
        } catch (e) {
          if (!cancelled) setError(e instanceof Error ? e.message : 'Synk misslyckades')
        }
      }
      if (!up) pulled.current = false
    }
    void check()
    const timer = setInterval(() => void check(), HEALTH_INTERVAL_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [pullAndMerge, push])

  useEffect(() => {
    if (!online || !pulled.current) return
    const timer = setTimeout(() => {
      push().catch((e: unknown) => setError(e instanceof Error ? e.message : 'Synk misslyckades'))
    }, PUSH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [online, objects, guide, push])

  return { online, lastSync, error, syncNow }
}
