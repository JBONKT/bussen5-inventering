import { useCallback, useMemo, useState } from 'react'
import { GuidePanel } from './components/GuidePanel'
import { PhotoCapture } from './components/PhotoCapture'
import { BILAGA1_IDS, META, SYSTEM_TYPES } from './data/seed'
import { downloadText, stamp, toCsv, toJsonBackup } from './lib/export'
import {
  allStatuses,
  GUIDE_STEPS,
  loadGuideState,
  nextOpenIndex,
  saveGuideState,
  type GuideLink,
  type GuideState,
} from './lib/guide'
import { useBridgeSync } from './lib/useBridgeSync'
import {
  createBlank,
  deleteObject,
  hintFaHg,
  loadObjects,
  resetToSeed,
  upsertObject,
} from './lib/storage'
import type { FaHg, InventoryObject, ModuleId, Status, View } from './types'

const STATUS_LABEL: Record<Status, string> = {
  ej_besokt: 'Ej besökt',
  ok: 'OK',
  anmarkning: 'Anmärkning',
  akut: 'Akut',
  ej_patraffat: 'Ej påträffat',
}

function statusClass(s: Status): string {
  return `pill ${s}`
}

export default function App() {
  const [objects, setObjects] = useState<InventoryObject[]>(() => loadObjects())
  const [view, setView] = useState<View>({ name: 'home' })
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState<Status | 'alla'>('alla')
  const [draft, setDraft] = useState<InventoryObject | null>(null)
  const [msg, setMsg] = useState('')
  const [guide, setGuideState] = useState<GuideState>(() => loadGuideState())

  const setGuide = useCallback((next: GuideState) => {
    saveGuideState(next)
    setGuideState(next)
  }, [])
  const bridge = useBridgeSync(objects, guide, setGuide)
  const statuses = useMemo(() => allStatuses(objects, guide), [objects, guide])
  const nextStepIdx = nextOpenIndex(statuses)

  const stallverk = useMemo(
    () => objects.filter((o) => o.module === 'stallverk'),
    [objects],
  )
  const objekt = useMemo(
    () => objects.filter((o) => o.module === 'objekt'),
    [objects],
  )
  const gaps = useMemo(
    () => objects.filter((o) => o.gapVsBilaga1),
    [objects],
  )
  const visited = objects.filter((o) => o.status !== 'ej_besokt').length

  function openList(module: ModuleId) {
    setQ('')
    setStatusFilter('alla')
    setView({ name: 'list', module })
  }

  function openEdit(id: string) {
    const obj = objects.find((o) => o.id === id)
    if (!obj) return
    setDraft({ ...obj })
    setView({ name: 'edit', objectId: id })
  }

  function navigateGuide(link: GuideLink) {
    switch (link.view) {
      case 'home':
        setView({ name: 'home' })
        return
      case 'edit': {
        const obj = objects.find((o) => o.inventarieId === link.objekt)
        if (obj) openEdit(obj.id)
        else setMsg(`Objektet ${link.objekt} finns inte i listan`)
        return
      }
      case 'list':
        openList(link.module)
        return
      case 'gaps':
        setView({ name: 'gaps' })
        return
      case 'export':
        setView({ name: 'export' })
        return
      default: {
        const never: never = link
        return never
      }
    }
  }

  function openNew(module: ModuleId) {
    setDraft(createBlank(module))
    setView({ name: 'new', module })
  }

  function saveDraft() {
    if (!draft) return
    if (!draft.inventarieId.trim()) {
      setMsg('Ange inventarie-ID')
      return
    }
    const next = upsertObject(objects, draft)
    setObjects(next)
    setMsg('Sparat lokalt')
    setView({ name: 'list', module: draft.module })
    setDraft(null)
  }

  function removeCurrent() {
    if (!draft) return
    if (!confirm(`Ta bort ${draft.inventarieId || 'objekt'}?`)) return
    setObjects(deleteObject(objects, draft.id))
    setDraft(null)
    setView({ name: 'list', module: draft.module })
  }

  function applyFaHint() {
    if (!draft) return
    const h = hintFaHg(draft.systemTyp, draft.inventarieId)
    if (!h) {
      setMsg('Ingen FA/HG-hint för denna typ')
      return
    }
    setDraft({ ...draft, faHg: h.faHg })
    setMsg(h.note)
  }

  async function exportCsv() {
    downloadText(`bussen5-inventering-${stamp()}.csv`, toCsv(objects), 'text/csv;charset=utf-8')
    setMsg('CSV nedladdad')
  }

  async function exportJson() {
    const json = await toJsonBackup(objects)
    downloadText(`bussen5-backup-${stamp()}.json`, json, 'application/json')
    setMsg('JSON-backup nedladdad (inkl. foton)')
  }

  function doReset() {
    if (!confirm('Återställ till seed-data? Egna ändringar och foton på objekt raderas.')) return
    setObjects(resetToSeed())
    setView({ name: 'home' })
    setMsg('Återställd till seed')
  }

  const listSource =
    view.name === 'list'
      ? view.module === 'stallverk'
        ? stallverk
        : objekt
      : []

  const filtered = listSource.filter((o) => {
    const hay = `${o.inventarieId} ${o.systemTyp} ${o.plats} ${o.notes}`.toLowerCase()
    const okQ = !q || hay.includes(q.toLowerCase())
    const okS = statusFilter === 'alla' || o.status === statusFilter
    return okQ && okS
  })

  const title =
    view.name === 'home'
      ? 'Inventering'
      : view.name === 'list' && view.module === 'stallverk'
        ? 'Ställverk'
        : view.name === 'list'
          ? 'Objekt'
          : view.name === 'gaps'
            ? 'Gap vs Bilaga 1'
            : view.name === 'export'
              ? 'Export'
              : view.name === 'guide'
                ? 'HauHau-guide'
                : view.name === 'checklist'
                  ? 'Checklista'
                  : draft?.inventarieId || 'Objekt'

  return (
    <div className="app">
      <div className="offline-banner">Offline-klart · data sparas i denna enhet (localStorage + IndexedDB)</div>
      <header className="topbar">
        {view.name !== 'home' ? (
          <button
            type="button"
            className="btn ghost"
            style={{ minHeight: 40, padding: '0 0.6rem' }}
            onClick={() => {
              if (view.name === 'edit' || view.name === 'new' || view.name === 'checklist') {
                setDraft(null)
                setView({ name: 'list', module: draft?.module ?? 'stallverk' })
              } else {
                setView({ name: 'home' })
              }
            }}
          >
            ←
          </button>
        ) : (
          <div className="brand-mark">B5</div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{title}</h1>
          <p className="sub">
            {META.fastighet} · {META.avtal} · {META.utforare}
          </p>
        </div>
      </header>

      {msg && (
        <div className="hint-box" style={{ margin: '0.75rem 1rem 0' }} role="status">
          {msg}
          <button type="button" style={{ float: 'right', color: 'var(--muted)' }} onClick={() => setMsg('')}>
            stäng
          </button>
        </div>
      )}

      <main className="content">
        {view.name === 'home' && (
          <>
            <section className="hero-home">
              <p className="site">Bussen 5 · Menigo / Distreal</p>
              <h2>Fältinventering</h2>
              <p>
                Mobil verktygslåda för okulär inventering. Baseline Sodexo 1751 — Vanås-utkast senare.
                Fullt tillträde; ingen brytning.
              </p>
            </section>

            <div className="stats-row">
              <div className="stat">
                <div className="n">{visited}</div>
                <div className="l">besökta</div>
              </div>
              <div className="stat">
                <div className="n">{stallverk.length}</div>
                <div className="l">ställverk</div>
              </div>
              <div className="stat">
                <div className="n">{gaps.length}</div>
                <div className="l">gap Bilaga 1</div>
              </div>
            </div>

            <button
              type="button"
              className="module-btn prio guide-home"
              onClick={() => {
                setGuide({ ...guide, lastOpenedAt: new Date().toISOString() })
                setView({ name: 'guide' })
              }}
            >
              <span className="badge">HauHau-guide</span>
              <span className="label">
                {nextStepIdx >= 0
                  ? `${guide.lastStepId ? 'Fortsätt' : 'Starta'}: steg ${nextStepIdx} · ${GUIDE_STEPS[nextStepIdx].titel}`
                  : 'Alla steg klara'}
              </span>
              <span className="hint">
                {statuses.filter((x) => x.done).length} av {GUIDE_STEPS.length} steg klara
                {guide.lastOpenedAt
                  ? ` · senast ${new Date(guide.lastOpenedAt).toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' })}`
                  : ''}
                {bridge.online ? ' · HauHau ansluten' : ''}
              </span>
            </button>

            <div className="module-grid">
              <button type="button" className="module-btn prio" onClick={() => openList('stallverk')}>
                <span className="badge">Prio 1</span>
                <span className="label">Ställverk</span>
                <span className="hint">
                  HT 070636 · T1–T3 · truckladd 16/17/22/32 · övriga elrum
                </span>
              </button>
              <button type="button" className="module-btn" onClick={() => openList('objekt')}>
                <span className="label">Objektinventering</span>
                <span className="hint">
                  Bilaga 1: LA01–LA07, LV1–20, UC m.fl. ({objekt.length} seedade)
                </span>
              </button>
              <button type="button" className="module-btn" onClick={() => setView({ name: 'gaps' })}>
                <span className="label">Gaplista</span>
                <span className="hint">Objekt som saknas i Bilaga 1 (ställverk, truckladd…)</span>
              </button>
              <button type="button" className="module-btn" onClick={() => setView({ name: 'export' })}>
                <span className="label">Export</span>
                <span className="hint">CSV till Sheets · JSON-backup med foton</span>
              </button>
            </div>

            <p className="footer-note">{META.baseline}</p>
          </>
        )}

        {view.name === 'guide' && (
          <GuidePanel
            guide={guide}
            statuses={statuses}
            bridge={bridge}
            onChange={setGuide}
            onNavigate={navigateGuide}
          />
        )}

        {view.name === 'list' && (
          <>
            <div className="list-tools">
              <input
                className="search"
                placeholder="Sök ID, plats, typ…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              <select
                className="filter-chip on"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as Status | 'alla')}
              >
                <option value="alla">Alla status</option>
                {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <div className="btn-row">
              <button type="button" className="btn primary" onClick={() => openNew(view.module)}>
                + Nytt objekt
              </button>
            </div>
            <ul className="obj-list">
              {filtered.map((o) => (
                <li key={o.id}>
                  <button type="button" className="obj-item" onClick={() => openEdit(o.id)}>
                    <span className="id">{o.inventarieId || '(utan ID)'}</span>
                    <span className="meta">
                      {o.systemTyp}
                      {o.plats ? ` · ${o.plats}` : ''}
                    </span>
                    <span className="row">
                      <span className={statusClass(o.status)}>{STATUS_LABEL[o.status]}</span>
                      {o.faHg && (
                        <span className={`pill ${o.faHg === 'HV' ? 'hv' : o.faHg === 'HG' ? 'hg' : ''}`}>
                          {o.faHg}
                        </span>
                      )}
                      {o.gapVsBilaga1 && <span className="pill gap">Gap Bilaga 1</span>}
                      {o.photoIds.length > 0 && <span className="pill">{o.photoIds.length} foto</span>}
                      {o.checklist && <span className="pill">Checklista</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {filtered.length === 0 && <p className="empty">Inga träffar</p>}
          </>
        )}

        {(view.name === 'edit' || view.name === 'new') && draft && (
          <ObjectForm
            draft={draft}
            setDraft={setDraft}
            onSave={saveDraft}
            onDelete={view.name === 'edit' ? removeCurrent : undefined}
            onFaHint={applyFaHint}
            onChecklist={() => setView({ name: 'checklist', objectId: draft.id })}
          />
        )}

        {view.name === 'checklist' && draft?.checklist && (
          <div className="check-list">
            <p className="hint-box">Fyll notering per check. Tom = ej gjord.</p>
            {Object.keys(draft.checklist).map((key) => (
              <div className="check-row" key={key}>
                <span>{key}</span>
                <input
                  value={draft.checklist?.[key] ?? ''}
                  placeholder="Notering…"
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      checklist: { ...draft.checklist!, [key]: e.target.value },
                    })
                  }
                />
              </div>
            ))}
            <button
              type="button"
              className="btn primary block"
              onClick={() => {
                setObjects(upsertObject(objects, draft))
                setView({ name: 'edit', objectId: draft.id })
                setMsg('Checklista sparad')
              }}
            >
              Klar · tillbaka till objekt
            </button>
          </div>
        )}

        {view.name === 'gaps' && (
          <>
            <p className="hint-box">
              Ställverk, truckladd, processkyl/frys och reservkraft saknas bland Bilaga 1:s 42 ID.
              Märkta objekt listas här.
            </p>
            <ul className="obj-list">
              {gaps.map((o) => (
                <li key={o.id}>
                  <button type="button" className="obj-item" onClick={() => openEdit(o.id)}>
                    <span className="id">{o.inventarieId}</span>
                    <span className="meta">
                      {o.systemTyp} · FA/HG {o.faHg || '?'}
                    </span>
                    <span className="row">
                      <span className={statusClass(o.status)}>{STATUS_LABEL[o.status]}</span>
                      <span className="pill gap">saknas-i-Bilaga1</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {view.name === 'export' && (
          <>
            <p className="hint-box">
              Exportera när WiFi finns. JSON inkluderar foton som base64. Data ligger kvar lokalt efter export.
            </p>
            <div className="btn-row" style={{ flexDirection: 'column' }}>
              <button type="button" className="btn primary block" onClick={() => void exportCsv()}>
                Ladda ner CSV ({objects.length} rader)
              </button>
              <button type="button" className="btn block" onClick={() => void exportJson()}>
                Ladda ner JSON-backup
              </button>
              <button type="button" className="btn danger block" onClick={doReset}>
                Återställ seed-data
              </button>
            </div>
            <p className="footer-note">
              Bilaga 1-ID i seed: {BILAGA1_IDS.length} · Ställverksseed: {stallverk.filter((o) => o.seeded).length}
            </p>
          </>
        )}
      </main>
    </div>
  )
}

function ObjectForm({
  draft,
  setDraft,
  onSave,
  onDelete,
  onFaHint,
  onChecklist,
}: {
  draft: InventoryObject
  setDraft: (o: InventoryObject) => void
  onSave: () => void
  onDelete?: () => void
  onFaHint: () => void
  onChecklist: () => void
}) {
  const set = <K extends keyof InventoryObject>(key: K, value: InventoryObject[K]) =>
    setDraft({ ...draft, [key]: value })

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
    >
      <div className="field">
        <label>Inventarie-ID</label>
        <input
          value={draft.inventarieId}
          onChange={(e) => set('inventarieId', e.target.value)}
          placeholder="t.ex. T1, 16-A1H, LA01"
          required
          autoComplete="off"
        />
      </div>
      <div className="field">
        <label>Systemtyp</label>
        <select value={draft.systemTyp} onChange={(e) => set('systemTyp', e.target.value)}>
          {SYSTEM_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>Plats / rum</label>
        <input value={draft.plats} onChange={(e) => set('plats', e.target.value)} />
      </div>
      <div className="field">
        <label>Tillverkare</label>
        <input value={draft.tillverkare} onChange={(e) => set('tillverkare', e.target.value)} />
      </div>
      <div className="field">
        <label>Typ / märkdata (V/A/IP…)</label>
        <input value={draft.typRating} onChange={(e) => set('typRating', e.target.value)} />
      </div>
      <div className="field">
        <label>År</label>
        <input value={draft.ar} onChange={(e) => set('ar', e.target.value)} inputMode="numeric" />
      </div>
      <div className="field">
        <label>Status</label>
        <select value={draft.status} onChange={(e) => set('status', e.target.value as Status)}>
          {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label>FA / HG (Bilaga 3)</label>
        <div className="btn-row">
          <select
            style={{ flex: 1, minHeight: 'var(--tap)' }}
            value={draft.faHg}
            onChange={(e) => set('faHg', e.target.value as FaHg)}
          >
            <option value="">—</option>
            <option value="HV">HV (hyresvärd/FA)</option>
            <option value="HG">HG (hyresgäst)</option>
            <option value="blandad">Blandad</option>
            <option value="okand">Okänd</option>
          </select>
          <button type="button" className="btn" onClick={onFaHint}>
            Hint
          </button>
        </div>
      </div>
      <div className="field">
        <label>Lastbeskrivning (etikett ordagrant)</label>
        <input
          value={draft.lastbeskrivning}
          onChange={(e) => set('lastbeskrivning', e.target.value)}
        />
      </div>
      <div className="field">
        <label>Matad zon / tavla</label>
        <input value={draft.matadZon} onChange={(e) => set('matadZon', e.target.value)} />
      </div>
      <div className="field">
        <label>Bilaga 1-ID</label>
        <input
          list="bilaga1"
          value={draft.bilaga1Id}
          onChange={(e) => {
            const v = e.target.value
            setDraft({
              ...draft,
              bilaga1Id: v,
              gapVsBilaga1: !v,
            })
          }}
          placeholder="Tom = gap vs Bilaga 1"
        />
        <datalist id="bilaga1">
          {BILAGA1_IDS.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </datalist>
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minHeight: 44 }}>
        <input
          type="checkbox"
          checked={draft.gapVsBilaga1}
          onChange={(e) => set('gapVsBilaga1', e.target.checked)}
          style={{ width: 22, height: 22 }}
        />
        Saknas i Bilaga 1 (gap)
      </label>
      <div className="field">
        <label>Serviceaktör</label>
        <input
          value={draft.serviceaktor}
          onChange={(e) => set('serviceaktor', e.target.value)}
          placeholder="Sevab / Assemblin / …"
        />
      </div>
      <div className="field">
        <label>Senaste service</label>
        <input
          value={draft.senasteService}
          onChange={(e) => set('senasteService', e.target.value)}
        />
      </div>
      <div className="field">
        <label>Anteckningar</label>
        <textarea value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
      </div>

      <PhotoCapture
        objectId={draft.id}
        photoIds={draft.photoIds}
        onChange={(photoIds) => set('photoIds', photoIds)}
      />

      {draft.checklist && (
        <button type="button" className="btn block" onClick={onChecklist}>
          Öppna ställverkschecklista ({Object.keys(draft.checklist).length} punkter)
        </button>
      )}

      <div className="btn-row" style={{ flexDirection: 'column' }}>
        <button type="submit" className="btn primary block">
          Spara
        </button>
        {onDelete && (
          <button type="button" className="btn danger block" onClick={onDelete}>
            Ta bort
          </button>
        )}
      </div>
    </form>
  )
}
