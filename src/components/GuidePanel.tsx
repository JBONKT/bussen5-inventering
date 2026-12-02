import { useState } from 'react'
import {
  askCommand,
  bridgeAsk,
  bridgeVisit,
  GUIDE_STEPS,
  hauhauPrompt,
  newMark,
  nextOpenIndex,
  START_COMMANDS,
  type GuideLink,
  type GuideState,
  type GuideStep,
  type StepStatus,
} from '../lib/guide'
import type { BridgeSync } from '../lib/useBridgeSync'

interface Props {
  guide: GuideState
  statuses: StepStatus[]
  bridge: BridgeSync
  onChange: (next: GuideState) => void
  onNavigate: (link: GuideLink) => void
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function linkLabel(link: GuideLink): string {
  switch (link.view) {
    case 'home':
      return 'Till startsidan'
    case 'edit':
      return `Öppna ${link.objekt}`
    case 'list':
      return link.module === 'stallverk' ? 'Öppna ställverkslistan' : 'Öppna objektlistan'
    case 'gaps':
      return 'Öppna gaplistan'
    case 'export':
      return 'Öppna export'
    default: {
      const never: never = link
      return never
    }
  }
}

export function GuidePanel({ guide, statuses, bridge, onChange, onNavigate }: Props) {
  const nextIdx = nextOpenIndex(statuses)
  const lastIdx = GUIDE_STEPS.findIndex((s) => s.id === guide.lastStepId)
  const [focusId, setFocusId] = useState<string>(() => {
    if (lastIdx >= 0 && !statuses[lastIdx]?.done) return GUIDE_STEPS[lastIdx].id
    return GUIDE_STEPS[nextIdx >= 0 ? nextIdx : GUIDE_STEPS.length - 1].id
  })
  const [note, setNote] = useState('')
  const [info, setInfo] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)

  const focusIdx = Math.max(
    0,
    GUIDE_STEPS.findIndex((s) => s.id === focusId),
  )
  const step: GuideStep = GUIDE_STEPS[focusIdx]
  const status = statuses[focusIdx]
  const doneCount = statuses.filter((s) => s.done).length
  const pct = Math.round((doneCount / GUIDE_STEPS.length) * 100)

  function focusStep(id: string) {
    setFocusId(id)
    setNote('')
    setAnswer('')
    onChange({ ...guide, lastStepId: id, lastOpenedAt: new Date().toISOString() })
  }

  function markDone() {
    onChange({
      ...guide,
      lastStepId: step.id,
      lastOpenedAt: new Date().toISOString(),
      manualDone: { ...guide.manualDone, [step.id]: newMark(note.trim()) },
    })
    setNote('')
    setInfo(
      bridge.online
        ? 'Markerat klart och sparat i HauHaus minne.'
        : 'Markerat klart i appen. Starta bryggan (npm run bridge) eller kör bussen5 klar i terminalen för att spara i HauHaus minne.',
    )
    const after = statuses.findIndex((s, i) => i > focusIdx && !s.done)
    if (after >= 0) setFocusId(GUIDE_STEPS[after].id)
  }

  function reopen() {
    const rest = { ...guide.manualDone }
    delete rest[step.id]
    onChange({ ...guide, manualDone: rest })
    setInfo('Steget öppnat igen.')
  }

  async function copyText(text: string, label: string) {
    const ok = await copy(text)
    setInfo(ok ? `${label} kopierat` : 'Kunde inte kopiera, markera och kopiera manuellt')
  }

  async function ask() {
    const prompt = question.trim() || hauhauPrompt(step, focusIdx)
    setBusy(true)
    setAnswer('')
    try {
      const res = await bridgeAsk(prompt)
      setAnswer(res.output || '(tomt svar)')
    } catch (e) {
      setAnswer(e instanceof Error ? e.message : 'Frågan misslyckades')
    } finally {
      setBusy(false)
    }
  }

  async function newVisit() {
    setBusy(true)
    try {
      const res = await bridgeVisit('')
      setInfo(res.ok ? 'Nytt besök sparat i HauHaus minne' : 'Besöket kunde inte sparas')
    } catch (e) {
      setInfo(e instanceof Error ? e.message : 'Besöket kunde inte sparas')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="guide">
      <section className="guide-progress">
        <div className="guide-bar" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
        <p>
          {doneCount} av {GUIDE_STEPS.length} steg klara
          {nextIdx >= 0 ? ` · nästa: steg ${nextIdx} ${GUIDE_STEPS[nextIdx].titel}` : ' · alla klara'}
        </p>
      </section>

      {info && (
        <p className="hint-box" role="status">
          {info}
        </p>
      )}

      <section className="guide-card">
        <div className="guide-head">
          <span className="pill">Steg {focusIdx}</span>
          <span className="pill">{step.fas}</span>
          <span className="pill">{step.tid}</span>
          {step.prio === 1 && <span className="pill gap">Prio 1</span>}
          <span className={`pill ${status.done ? 'ok' : 'ej_besokt'}`}>
            {status.done ? 'Klar' : 'Öppet'}
          </span>
        </div>
        <h2>{step.titel}</h2>
        <p className="guide-goal">{step.mal}</p>
        {status.why && <p className="guide-why">{status.why}</p>}

        <h3>Gör</h3>
        <ol className="guide-list">
          {step.gor.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ol>

        {step.foto.length > 0 && (
          <>
            <h3>Foton</h3>
            <ul className="guide-list mono">
              {step.foto.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </>
        )}

        <h3>Spara</h3>
        <ul className="guide-list">
          {step.spara.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>

        {step.fahg && (
          <p className="guide-meta">
            <strong>FA/HG:</strong> {step.fahg}
          </p>
        )}
        {step.oppet.length > 0 && (
          <p className="guide-meta">
            <strong>Öppna punkter:</strong> {step.oppet.join(', ')}
          </p>
        )}

        <div className="btn-row guide-actions">
          <button type="button" className="btn primary" onClick={() => onNavigate(step.appLink)}>
            {linkLabel(step.appLink)}
          </button>
          {!status.done && (
            <button type="button" className="btn" onClick={markDone}>
              Markera klart
            </button>
          )}
          {guide.manualDone[step.id] && (
            <button type="button" className="btn ghost" onClick={reopen}>
              Öppna igen
            </button>
          )}
        </div>
        {!status.done && (
          <div className="field">
            <label htmlFor="guide-note">Fynd i en mening (följer med till HauHau)</label>
            <input
              id="guide-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="t.ex. T1 huvudbrytare E2N 20, 2000 A, märkt enligt V4"
            />
          </div>
        )}
      </section>

      <section className="guide-card">
        <h3>HauHau</h3>
        <p className="guide-meta">
          <span className={`dot ${bridge.online ? 'on' : ''}`} aria-hidden="true" />
          {bridge.online
            ? `Bryggan är uppe${bridge.lastSync ? ` · synkad ${bridge.lastSync}` : ''}`
            : 'Bryggan är nere. Appen funkar ändå; kopiera kommandon till terminalen.'}
        </p>
        {bridge.error && <p className="guide-why">{bridge.error}</p>}

        <div className="btn-row">
          <button
            type="button"
            className="btn"
            onClick={() => void copyText(START_COMMANDS.start, 'Startkommando')}
          >
            Kopiera: {START_COMMANDS.start}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void copyText(START_COMMANDS.resume, 'Återupptagningskommando')}
          >
            Kopiera: återuppta
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void copyText(askCommand(hauhauPrompt(step, focusIdx)), 'Frågekommando')}
          >
            Kopiera: fråga om detta steg
          </button>
        </div>

        {bridge.online && (
          <>
            <div className="field">
              <label htmlFor="guide-ask">Fråga HauHau (tom = guida detta steg)</label>
              <textarea
                id="guide-ask"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="t.ex. Vad ska jag fotografera på T2?"
              />
            </div>
            <div className="btn-row">
              <button type="button" className="btn primary" disabled={busy} onClick={() => void ask()}>
                {busy ? 'HauHau tänker…' : 'Fråga HauHau'}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => void bridge.syncNow()}>
                Synka nu
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => void newVisit()}>
                Nytt besök
              </button>
            </div>
            {answer && <pre className="guide-answer">{answer}</pre>}
          </>
        )}
      </section>

      <section className="guide-card">
        <h3>Alla steg</h3>
        <ul className="obj-list">
          {GUIDE_STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                className={`obj-item ${s.id === step.id ? 'guide-current' : ''}`}
                onClick={() => focusStep(s.id)}
              >
                <span className="id">
                  {i}. {s.titel}
                </span>
                <span className="row">
                  <span className="pill">{s.fas}</span>
                  <span className={`pill ${statuses[i].done ? 'ok' : 'ej_besokt'}`}>
                    {statuses[i].done ? 'Klar' : 'Öppet'}
                  </span>
                  {i === nextIdx && <span className="pill gap">Nästa</span>}
                  {statuses[i].why && <span className="meta">{statuses[i].why}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
