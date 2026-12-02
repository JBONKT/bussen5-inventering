export type Status = 'ej_besokt' | 'ok' | 'anmarkning' | 'akut' | 'ej_patraffat'
export type FaHg = 'HV' | 'HG' | 'blandad' | 'okand' | ''
export type ModuleId = 'stallverk' | 'objekt'

export interface InventoryObject {
  id: string
  inventarieId: string
  systemTyp: string
  plats: string
  tillverkare: string
  typRating: string
  ar: string
  status: Status
  faHg: FaHg
  lastbeskrivning: string
  matadZon: string
  serviceaktor: string
  senasteService: string
  bilaga1Id: string
  gapVsBilaga1: boolean
  notes: string
  module: ModuleId
  seeded: boolean
  photoIds: string[]
  checklist?: Record<string, string>
  updatedAt: string
  createdAt: string
}

export interface PhotoRecord {
  id: string
  objectId: string
  blob: Blob
  mimeType: string
  createdAt: string
  caption: string
}

export interface SeedTemplate {
  inventarieId: string
  systemTyp: string
  plats: string
  tillverkare: string
  typRating: string
  ar: string
  faHg: FaHg
  bilaga1Id: string
  gapVsBilaga1: boolean
  notes: string
  module: ModuleId
  lastbeskrivning?: string
  checklistKeys?: string[]
}

export type View =
  | { name: 'home' }
  | { name: 'list'; module: ModuleId }
  | { name: 'edit'; objectId: string }
  | { name: 'new'; module: ModuleId }
  | { name: 'gaps' }
  | { name: 'export' }
  | { name: 'guide' }
  | { name: 'checklist'; objectId: string }
