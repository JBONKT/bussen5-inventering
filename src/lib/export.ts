import type { InventoryObject } from '../types'
import { META } from '../data/seed'
import { getAllPhotos } from './storage'

const CSV_COLS = [
  'inventarieId',
  'systemTyp',
  'plats',
  'tillverkare',
  'typRating',
  'ar',
  'status',
  'faHg',
  'lastbeskrivning',
  'matadZon',
  'serviceaktor',
  'senasteService',
  'bilaga1Id',
  'gapVsBilaga1',
  'notes',
  'module',
  'photoCount',
  'updatedAt',
] as const

function escapeCsv(v: string | boolean | number): string {
  const s = String(v ?? '')
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function toCsv(objects: InventoryObject[]): string {
  const header = CSV_COLS.join(',')
  const rows = objects.map((o) =>
    CSV_COLS.map((c) => {
      if (c === 'photoCount') return escapeCsv(o.photoIds.length)
      return escapeCsv(o[c] as string | boolean)
    }).join(','),
  )
  return '\uFEFF' + [header, ...rows].join('\n')
}

export async function toJsonBackup(objects: InventoryObject[]): Promise<string> {
  const photos = await getAllPhotos()
  const photoMeta = photos.map((p) => ({
    id: p.id,
    objectId: p.objectId,
    mimeType: p.mimeType,
    createdAt: p.createdAt,
    caption: p.caption,
    // base64 for portability (field backup)
  }))

  // Include photo blobs as base64 for true backup
  const withData = await Promise.all(
    photos.map(async (p) => {
      const buf = await p.blob.arrayBuffer()
      const bytes = new Uint8Array(buf)
      let binary = ''
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!)
      return {
        id: p.id,
        objectId: p.objectId,
        mimeType: p.mimeType,
        createdAt: p.createdAt,
        caption: p.caption,
        dataBase64: btoa(binary),
      }
    }),
  )

  return JSON.stringify(
    {
      meta: { ...META, exportedAt: new Date().toISOString(), photoMetaCount: photoMeta.length },
      objects,
      photos: withData,
    },
    null,
    2,
  )
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function stamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}
