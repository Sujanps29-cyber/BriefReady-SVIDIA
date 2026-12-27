import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { API_BASE, SAMPLE_REQUESTS } from '../data/samplesAndLexicon'

const REGIONAL_PACKS = [
  { id: 'hinglish', label: 'Hinglish (Hindi-English)', sampleId: 'hinglish-ecommerce-dm', example: 'Website jaldi chahiye, payment option bhi add karna hai.' },
  { id: 'kannada_english', label: 'Kannada-English (Kanglish)', sampleId: 'kanglish-bakery-dm', example: 'Website bega beku, payment option haakbeku.' },
  { id: 'tamil_english', label: 'Tamil-English (Tanglish)', sampleId: 'tanglish-store-dm', example: 'Website seekiram venum, payment option add pannanum.' },
  { id: 'telugu_english', label: 'Telugu-English (Tenglish)', sampleId: 'tenglish-clinic-dm', example: 'Website twaraga kavali, payment option add cheyali.' },
  { id: 'marathi_english', label: 'Marathi-English (Minglish)', sampleId: 'minglish-cafe-dm', example: 'Website lavkar pahije, payment option add karaycha aahe.' },
]

export default function IntegrationsHubView({ analysis, onLoadAnalysisToStudio, onTestSampleInStudio, onBack }) {
  const [target, setTarget] = useState('jira')
  const [workspaceKey, setWorkspaceKey] = useState('SV')
  const [exportBundle, setExportBundle] = useState(null)
  const [exportLoading, setExportLoading] = useState(false)
  const [pushUrl, setPushUrl] = useState('')
  const [pushStatus, setPushStatus] = useState('')
  const [pushing, setPushing] = useState(false)

  // Intake webhook simulator
  const [channel, setChannel] = useState('whatsapp')
  const [sender, setSender] = useState('Karthik Rao')
  const [subject, setSubject] = useState('Bakery Website Order Flow')
  const [body, setBody] = useState('Namaskara team, website bega beku with payment option haakbeku and Home, Menu, Contact pages. Budget innu fix aagilla.')
  const [ingesting, setIngesting] = useState(false)
  const [events, setEvents] = useState([])
  const [banner, setBanner] = useState('')
  const [bannerKind, setBannerKind] = useState('ok')
  const exportReqRef = useRef(0)

  function flash(msg, kind = 'ok') {
    setBannerKind(kind)
    setBanner(msg)
    window.setTimeout(() => setBanner(''), 2800)
  }

  async function refreshEvents() {
    try {
      const res = await fetch(`${API_BASE}/api/webhooks/intake`)
      if (!res.ok) return
      const data = await res.json()
      setEvents(data.events || [])
    } catch {
      // Offline mode
    }
  }

  useEffect(() => {
    refreshEvents()
  }, [])

  async function handleGenerateExport(nextTarget = target) {
    if (!analysis) return
    const seq = ++exportReqRef.current
    setExportLoading(true)
    setTarget(nextTarget)
    try {
      const res = await fetch(`${API_BASE}/api/integrations/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis,
          target: nextTarget,
          workspace_key: workspaceKey.trim() || 'BR',
        }),
      })
      if (seq !== exportReqRef.current) return
      if (res.ok) {
        setExportBundle(await res.json())
        flash(`Generated ${nextTarget.toUpperCase()} Sprint-Board Payload`)
      } else {
        const err = await res.json().catch(() => ({}))
        flash(err.detail || `Could not build ${nextTarget.toUpperCase()} payload`, 'err')
      }
    } catch {
      if (seq === exportReqRef.current) {
        flash('Backend offline — start FastAPI to build API payloads', 'err')
      }
    } finally {
      if (seq === exportReqRef.current) setExportLoading(false)
    }
  }

  useEffect(() => {
    if (analysis) {
      handleGenerateExport(target)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis?.analysis_id])

  async function handlePushWebhook(e) {
    e.preventDefault()
    if (!analysis || !pushUrl.trim() || pushing) return
    setPushing(true)
    setPushStatus('')
    try {
      const res = await fetch(`${API_BASE}/api/integrations/push`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis,
          target,
          workspace_key: workspaceKey.trim() || 'BR',
          webhook_url: pushUrl.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setPushStatus(`Blocked: ${data.detail || 'Invalid webhook URL'}`)
      } else {
        setPushStatus(data.ok ? `✓ Pushed (${data.status_code}) — ${data.issue_count} issues sent` : `Remote responded ${data.status_code}: ${data.response_preview}`)
      }
    } catch {
      setPushStatus('Network error while contacting outbound webhook.')
    } finally {
      setPushing(false)
    }
  }

  async function handleSimulateIntake(e) {
    e.preventDefault()
    if (ingesting) return
    if (body.trim().length < 3) {
      flash('Please enter at least 3 characters in the webhook message body.', 'err')
      return
    }
    setIngesting(true)
    try {
      const res = await fetch(`${API_BASE}/api/webhooks/intake`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          sender: sender.trim() || 'Client',
          subject: subject.trim(),
          body: body.trim(),
          auto_create_share_link: true,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        await refreshEvents()
        flash(`Ingested ${channel.toUpperCase()} message · Share link created`)
        if (data.analysis) onLoadAnalysisToStudio(data.analysis, false)
      } else {
        flash(data.detail || 'Webhook ingestion rejected — check your message input.', 'err')
      }
    } catch {
      flash('Webhook intake requires the live backend.', 'err')
    } finally {
      setIngesting(false)
    }
  }

  function downloadText(content, filename, type) {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    flash(`Downloaded ${filename}`)
  }

  async function copyPayload(text) {
    try {
      await navigator.clipboard.writeText(text)
      flash('Copied Payload to Clipboard')
    } catch {
      flash('Copy blocked by browser permissions')
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="subview-stack"
    >
      <div className="glass-card subview-hero">
        <div>
          <span className="card-tag gold-tag">ROUND 3 · INTEGRATIONS, WEBHOOKS &amp; REGIONAL NLP</span>
          <h2>Intake Webhooks, Sprint-Board Sync &amp; 5-Language Corpus</h2>
          <p>
            Ingest forwarded WhatsApp, Email, or Slack briefs automatically, export verified requirements directly to Jira, Linear, or Notion, and test all 5 Indian code-mixed language packs.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
          ← Back to Studio
        </button>
      </div>

      {banner && (
        <div
          className={bannerKind === 'err' ? 'share-error-bar' : 'toast-pill'}
          role={bannerKind === 'err' ? 'alert' : 'status'}
        >
          {bannerKind === 'err' ? `⚠ ${banner}` : `✓ ${banner}`}
        </div>
      )}

      {/* SECTION 1: SPRINT-BOARD HANDOVER SYNC */}
      <section className="glass-card">
        <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="card-tag">IMPROVEMENT #3 · JIRA, LINEAR &amp; NOTION SYNC</span>
            <h3>One-Click Sprint Backlog Export</h3>
          </div>
          <div className="filter-pills">
            {[
              ['jira', 'Jira Cloud (ADF + CSV)'],
              ['linear', 'Linear (GraphQL)'],
              ['notion', 'Notion (Blocks API)'],
            ].map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                className={`filter-pill ${target === id ? 'active' : ''}`}
                onClick={() => handleGenerateExport(id)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="integration-toolbar">
          <label htmlFor="ws-key">Workspace / Project Key:</label>
          <input
            id="ws-key"
            type="text"
            value={workspaceKey}
            onChange={e => setWorkspaceKey(e.target.value)}
            placeholder="SV / TEAM_ID / DB_ID"
            className="share-input"
            style={{ maxWidth: 180 }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={exportLoading || !analysis}
            onClick={() => handleGenerateExport(target)}
          >
            {exportLoading ? 'Building…' : 'Rebuild Payload'}
          </button>
          {exportBundle && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyPayload(JSON.stringify(exportBundle.payload, null, 2))}
              >
                Copy JSON
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => downloadText(JSON.stringify(exportBundle.payload, null, 2), `briefready-${target}.json`, 'application/json')}
              >
                Download JSON
              </button>
              {exportBundle.csv && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => downloadText(exportBundle.csv, `briefready-jira.csv`, 'text/csv')}
                >
                  Download Jira CSV
                </button>
              )}
            </>
          )}
        </div>

        {exportBundle && (
          <div className="integration-split">
            <div className="integration-box">
              <small>STRUCTURED PREVIEW ({exportBundle.issue_count} ITEMS)</small>
              <pre>{exportBundle.preview_markdown}</pre>
            </div>
            <div className="integration-box">
              <small>API PAYLOAD ({exportBundle.target.toUpperCase()})</small>
              <pre>{JSON.stringify(exportBundle.payload, null, 2).slice(0, 2200)}</pre>
            </div>
          </div>
        )}

        <form onSubmit={handlePushWebhook} className="outbound-push-form">
          <input
            type="url"
            value={pushUrl}
            onChange={e => setPushUrl(e.target.value)}
            placeholder="Optional: HTTPS webhook endpoint (SSRF-protected; blocks private/localhost IPs)"
            className="share-input"
          />
          <button type="submit" className="btn btn-secondary btn-sm" disabled={pushing || !pushUrl.trim()}>
            {pushing ? 'Dispatching…' : 'Push Over HTTPS'}
          </button>
        </form>
        {pushStatus && <div className="push-status-note">{pushStatus}</div>}
      </section>

      {/* SECTION 2: INTAKE WEBHOOK SIMULATOR & INBOX */}
      <section className="glass-card">
        <div className="pane-header">
          <div>
            <span className="card-tag gold-tag">DIRECT INTAKE WEBHOOK · POST /api/webhooks/intake</span>
            <h3>Webhook Simulator &amp; Live Intake Inbox ({events.length})</h3>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={refreshEvents}>
            Refresh Inbox
          </button>
        </div>

        <form onSubmit={handleSimulateIntake} className="intake-sim-form">
          <div className="intake-row-3">
            <select value={channel} onChange={e => setChannel(e.target.value)} className="share-input">
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
              <option value="slack">Slack</option>
              <option value="webhook">Webhook</option>
            </select>
            <input type="text" value={sender} onChange={e => setSender(e.target.value)} placeholder="Sender name" className="share-input" />
            <input type="text" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject / thread label" className="share-input" />
          </div>
          <textarea rows={2} value={body} onChange={e => setBody(e.target.value)} className="share-input" placeholder="Forwarded client message..." />
          <button type="submit" className="btn btn-primary btn-sm" disabled={ingesting}>
            {ingesting ? 'Ingesting…' : 'Simulate Webhook Intake & Auto-Create Client Link →'}
          </button>
        </form>

        <div className="trace-table-scroll" style={{ marginTop: 12 }}>
          <table className="trace-table">
            <thead>
              <tr>
                <th>Channel</th>
                <th>Sender</th>
                <th>Subject / Preview</th>
                <th>Clarity</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 ? (
                <tr><td colSpan={5} style={{ color: 'var(--text-muted)' }}>No webhook events ingested yet — use the simulator above to test end-to-end intake.</td></tr>
              ) : (
                events.map(ev => (
                  <tr key={ev.id}>
                    <td><span className="axis-chip">{String(ev.channel).toUpperCase()}</span></td>
                    <td><strong>{ev.sender}</strong></td>
                    <td>
                      <strong>{ev.subject}</strong>
                      <div className="trace-axis-sub">{ev.body_preview}</div>
                    </td>
                    <td><span className="status-badge confirmed">{ev.clarity_score}%</span></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onLoadAnalysisToStudio(ev.analysis, true)}
                        >
                          Open in Studio
                        </button>
                        {ev.share_path && (
                          <a href={ev.share_path} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                            Client Link ↗
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* SECTION 3: 5 REGIONAL CODE-MIXED LANGUAGE PACKS */}
      <section className="glass-card">
        <div className="pane-header">
          <div>
            <span className="card-tag emerald-tag">IMPROVEMENT #2 · 5 REGIONAL CODE-MIXED LANGUAGES</span>
            <h3>Quote-Preserving Indian Regional NLP Packs</h3>
          </div>
        </div>
        <div className="regional-cards-grid">
          {REGIONAL_PACKS.map(pack => {
            const sample = SAMPLE_REQUESTS.find(s => s.id === pack.sampleId)
            return (
              <div key={pack.id} className="regional-pack-card">
                <span className="status-badge confirmed">{pack.label}</span>
                <p>“{pack.example}”</p>
                {sample && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onTestSampleInStudio(sample.text)}
                  >
                    Run Sample in Studio →
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    </motion.div>
  )
}
