import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { SAMPLE_REQUESTS, formatQuestionsClient } from '../data/samplesAndLexicon'

function HighlightedSourceText({ text, spans, activePointId, onSelectSpan }) {
  const segments = useMemo(() => {
    if (!text) return []
    if (!spans || spans.length === 0) return [{ type: 'plain', text }]

    const sorted = [...spans].sort((a, b) => a.start - b.start)
    const out = []
    let cursor = 0
    sorted.forEach(sp => {
      if (sp.start > cursor) {
        out.push({ type: 'plain', text: text.slice(cursor, sp.start) })
      }
      if (sp.start >= cursor && sp.end <= text.length) {
        out.push({ type: 'span', span: sp, text: text.slice(sp.start, sp.end) })
        cursor = sp.end
      }
    })
    if (cursor < text.length) {
      out.push({ type: 'plain', text: text.slice(cursor) })
    }
    return out
  }, [text, spans])

  return (
    <div className="source-quote-box">
      {segments.map((seg, i) => {
        if (seg.type === 'plain') return <span key={i}>{seg.text}</span>
        const isActive = activePointId === seg.span.id
        return (
          <button
            key={seg.span.id}
            type="button"
            onClick={() => onSelectSpan(seg.span.id)}
            title={`${seg.span.status.toUpperCase()} · ${seg.span.label} [${seg.span.start}:${seg.span.end}]`}
            className={`quote-highlight ${seg.span.status} ${isActive ? 'is-focused' : ''}`}
          >
            {seg.text}
          </button>
        )
      })}
    </div>
  )
}

export default function WorkspaceView({
  rawInput,
  setRawInput,
  scrubPii,
  setScrubPii,
  loading,
  analysis,
  userSession,
  dbInfo,
  onAnalyze,
  onUpdateAnalysis,
  onSaveDraft,
  onOpenLab,
  onOpenXai,
}) {
  const [centerTab, setCenterTab] = useState('triage') // 'triage' | 'brief' | 'checklist'
  const [statusFilter, setStatusFilter] = useState('all')
  const [activePointId, setActivePointId] = useState(null)
  const [channelFormat, setChannelFormat] = useState('whatsapp')
  const [copiedBanner, setCopiedBanner] = useState('')
  const [newChecklistText, setNewChecklistText] = useState('')
  const [newQuestionText, setNewQuestionText] = useState('')

  function flashCopied(label) {
    setCopiedBanner(label)
    window.setTimeout(() => setCopiedBanner(''), 2400)
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text)
      flashCopied(label)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      flashCopied(label)
    }
  }

  function handleSelectSample(sampleText) {
    setRawInput(sampleText)
    onAnalyze(sampleText, scrubPii)
  }

  function handleBriefFieldChange(field, value) {
    if (!analysis) return
    onUpdateAnalysis({
      ...analysis,
      draft_brief: {
        ...analysis.draft_brief,
        [field]: value,
      },
    })
  }

  function recomputeScores(updatedPoints, prevBreakdown) {
    if (!prevBreakdown || prevBreakdown.length === 0) return {}
    let total = 0
    const nextBreakdown = prevBreakdown.map(ax => {
      const c = updatedPoints.filter(p => p.axis === ax.axis && p.status === 'confirmed').length
      const u = updatedPoints.filter(p => p.axis === ax.axis && p.status === 'unclear').length
      const m = updatedPoints.filter(p => p.axis === ax.axis && p.status === 'missing').length
      let score = 0
      let status = 'missing'
      if (c > 0 && u === 0 && m === 0) {
        score = ax.max_score
        status = 'confirmed'
      } else if (c > 0) {
        score = Number((ax.max_score * 0.55).toFixed(1))
        status = 'unclear'
      } else if (u > 0) {
        score = Number((ax.max_score * 0.2).toFixed(1))
        status = 'unclear'
      }
      total += score
      return {
        ...ax,
        score,
        status,
        confirmed_count: c,
        unclear_count: u,
        missing_count: m,
      }
    })
    const clarity_score = Math.max(0, Math.min(100, Math.round(total)))
    const readiness_label =
      clarity_score >= 75
        ? 'Strong Scope — Ready to Lock Brief'
        : clarity_score >= 40
          ? 'Partial Clarity — Clarify Highlighted Gaps'
          : 'Critical Gaps — Clarify Before Quoting'
    return { axis_breakdown: nextBreakdown, clarity_score, readiness_label }
  }

  function handlePointStatusChange(id, newStatus) {
    if (!analysis) return
    const updatedPoints = analysis.triaged_points.map(pt =>
      pt.id === id ? { ...pt, status: newStatus } : pt,
    )
    onUpdateAnalysis({
      ...analysis,
      triaged_points: updatedPoints,
      ...recomputeScores(updatedPoints, analysis.axis_breakdown),
    })
  }

  function handleToggleChecklist(id) {
    if (!analysis) return
    const updated = analysis.deliverables_checklist.map(c =>
      c.id === id ? { ...c, checked: !c.checked } : c,
    )
    onUpdateAnalysis({ ...analysis, deliverables_checklist: updated })
  }

  function handleEditChecklistTitle(id, title) {
    if (!analysis) return
    const updated = analysis.deliverables_checklist.map(c =>
      c.id === id ? { ...c, title } : c,
    )
    onUpdateAnalysis({ ...analysis, deliverables_checklist: updated })
  }

  function handleToggleChecklistStatus(id) {
    if (!analysis) return
    const updated = analysis.deliverables_checklist.map(c =>
      c.id === id
        ? { ...c, status: c.status === 'confirmed' ? 'to_be_confirmed' : 'confirmed' }
        : c,
    )
    onUpdateAnalysis({ ...analysis, deliverables_checklist: updated })
  }

  function handleDeleteChecklist(id) {
    if (!analysis) return
    onUpdateAnalysis({
      ...analysis,
      deliverables_checklist: analysis.deliverables_checklist.filter(c => c.id !== id),
    })
  }

  function handleAddChecklist(e) {
    e.preventDefault()
    if (!analysis || !newChecklistText.trim()) return
    const next = {
      id: `chk-user-${Date.now()}`,
      title: newChecklistText.trim(),
      status: 'confirmed',
      checked: false,
      citation: 'Added manually by user',
      axis: 'deliverables',
    }
    onUpdateAnalysis({
      ...analysis,
      deliverables_checklist: [...analysis.deliverables_checklist, next],
    })
    setNewChecklistText('')
  }

  function handleEditQuestion(id, question) {
    if (!analysis) return
    const updated = analysis.client_questions.map(q =>
      q.id === id ? { ...q, question } : q,
    )
    onUpdateAnalysis({
      ...analysis,
      client_questions: updated,
      formatted_questions: formatQuestionsClient(updated),
    })
  }

  function handleDeleteQuestion(id) {
    if (!analysis) return
    const updated = analysis.client_questions.filter(q => q.id !== id)
    onUpdateAnalysis({
      ...analysis,
      client_questions: updated,
      formatted_questions: formatQuestionsClient(updated),
    })
  }

  function handleAddQuestion(e) {
    e.preventDefault()
    if (!analysis || !newQuestionText.trim()) return
    const updated = [
      ...analysis.client_questions,
      {
        id: `q-user-${Date.now()}`,
        priority: 'P1',
        axis: 'deliverables',
        question: newQuestionText.trim(),
        reason: 'Added manually by builder',
      },
    ]
    onUpdateAnalysis({
      ...analysis,
      client_questions: updated,
      formatted_questions: formatQuestionsClient(updated),
    })
    setNewQuestionText('')
  }

  function buildFullMarkdown() {
    if (!analysis) return ''
    const b = analysis.draft_brief
    const conf = analysis.triaged_points.filter(p => p.status === 'confirmed')
    const uncl = analysis.triaged_points.filter(p => p.status === 'unclear')
    const miss = analysis.triaged_points.filter(p => p.status === 'missing')

    return [
      `# BriefReady — Verified Project Brief`,
      `**Scope Clarity Score:** ${analysis.clarity_score}% (${analysis.readiness_label})`,
      ``,
      `## Original Client Request`,
      `> ${analysis.processed_request}`,
      ``,
      `## Editable Brief (Confirmed Details Only)`,
      `- **Summary:** ${b.project_summary}`,
      `- **Deliverables:** ${b.deliverables}`,
      `- **Key Features:** ${b.key_features}`,
      `- **Timeline:** ${b.timeline}`,
      `- **Content & Ownership:** ${b.content_and_ownership}`,
      `- **Constraints & Budget:** ${b.constraints_and_budget}`,
      `- **Definition of Done:** ${b.definition_of_done}`,
      ``,
      `## Confirmed Requirements`,
      ...(conf.length ? conf.map(p => `- **${p.title}** — Cite: \`"${p.quote}"\``) : ['- To be confirmed']),
      ``,
      `## Unclear Wording`,
      ...(uncl.length ? uncl.map(p => `- **${p.title}** — Cite: \`"${p.quote}"\` (${p.detail})`) : ['- None']),
      ``,
      `## Missing Decisions`,
      ...(miss.length ? miss.map(p => `- **${p.title}** — ${p.detail}`) : ['- None']),
      ``,
      `## Deliverables Checklist`,
      ...analysis.deliverables_checklist.map(
        c =>
          `- [${c.checked ? 'x' : ' '}] ${c.title} (${c.status === 'confirmed' ? 'CONFIRMED' : 'To be confirmed'})`,
      ),
      ``,
      `## Client Questions`,
      ...analysis.client_questions.map((q, i) => `${i + 1}. [${q.priority}] ${q.question}`),
    ].join('\n')
  }

  function downloadJson() {
    if (!analysis) return
    const blob = new Blob([JSON.stringify(analysis, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `briefready-${analysis.analysis_id}.json`
    a.click()
    URL.revokeObjectURL(url)
    flashCopied('Downloaded JSON')
  }

  const filteredPoints = useMemo(() => {
    if (!analysis) return []
    if (statusFilter === 'all') return analysis.triaged_points
    return analysis.triaged_points.filter(p => p.status === statusFilter)
  }, [analysis, statusFilter])

  const counts = useMemo(() => {
    if (!analysis) return { confirmed: 0, unclear: 0, missing: 0 }
    return {
      confirmed: analysis.triaged_points.filter(p => p.status === 'confirmed').length,
      unclear: analysis.triaged_points.filter(p => p.status === 'unclear').length,
      missing: analysis.triaged_points.filter(p => p.status === 'missing').length,
    }
  }, [analysis])

  const formattedBundle = analysis ? formatQuestionsClient(analysis.client_questions) : null

  const telemetry = useMemo(() => {
    if (!analysis) return null
    const words = analysis.processed_request.trim().split(/\s+/).filter(Boolean).length
    const vagueRatio = words > 0 ? Math.round((counts.unclear / Math.max(1, words)) * 100) : 0
    const p0Count = analysis.client_questions.filter(q => q.priority === 'P0').length
    const mongoLive = dbInfo?.mode === 'mongodb_atlas' && dbInfo?.connected
    return {
      words,
      vagueRatio,
      p0Count,
      storageLabel: userSession
        ? mongoLive
          ? 'MongoDB Atlas Synced'
          : 'Account DB Saved'
        : 'Browser Local Draft',
    }
  }, [analysis, counts.unclear, dbInfo, userSession])

  return (
    <motion.div
      className="studio-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      {/* Top Composer Card */}
      <section className="glass-card composer-card">
        <div className="composer-head">
          <div>
            <span className="eyebrow">PASTE CLIENT REQUEST · ZERO INTEGRATIONS REQUIRED</span>
            <h2>BriefReady Evidence Triage Studio</h2>
          </div>

          <div className="composer-controls">
            <label className="pii-toggle">
              <input
                type="checkbox"
                checked={scrubPii}
                onChange={e => setScrubPii(e.target.checked)}
              />
              <span>Mask Emails &amp; Phones (PII)</span>
            </label>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={loading || !rawInput.trim()}
              onClick={() => onAnalyze(rawInput, scrubPii)}
            >
              {loading ? 'Verifying...' : 'Analyze & Verify Brief →'}
            </button>
          </div>
        </div>

        <textarea
          className="composer-textarea"
          rows={3}
          value={rawInput}
          onChange={e => setRawInput(e.target.value)}
          placeholder='Paste a chat message or email here (e.g., "Build a modern website quickly.")'
        />

        <div className="sample-strip">
          <span className="sample-label">One-click samples:</span>
          {SAMPLE_REQUESTS.map(s => (
            <button
              key={s.id}
              type="button"
              className={`sample-chip ${rawInput.trim() === s.text.trim() ? 'active' : ''}`}
              onClick={() => handleSelectSample(s.text)}
            >
              <span>{s.title}</span>
              <small>{s.tag}</small>
            </button>
          ))}
        </div>
      </section>

      {copiedBanner && <div className="toast-pill">✓ {copiedBanner}</div>}

      {analysis && telemetry && (
        <div className="telemetry-strip glass-card">
          <div className="telemetry-stats-row">
            <div>
              <small>WORDS SCANNED</small>
              <strong>{telemetry.words}</strong>
            </div>
            <div>
              <small>AMBIGUITY DENSITY</small>
              <strong style={{ color: telemetry.vagueRatio > 15 ? 'var(--amber)' : 'var(--positive)' }}>
                {telemetry.vagueRatio}%
              </strong>
            </div>
            <div>
              <small>P0 BLOCKERS</small>
              <strong style={{ color: telemetry.p0Count > 0 ? 'var(--crimson)' : 'var(--positive)' }}>
                {telemetry.p0Count}
              </strong>
            </div>
            <div>
              <small>VERIFIER SPEED</small>
              <strong>{analysis.latency_ms} ms</strong>
            </div>
            <div>
              <small>PERSISTENCE</small>
              <strong style={{ fontSize: 12 }}>{telemetry.storageLabel}</strong>
            </div>
          </div>

          <div className="verdict-banner">
            <span className={`verdict-dot ${analysis.clarity_score >= 75 ? 'ok' : 'warn'}`} />
            <span>
              {analysis.clarity_score >= 75
                ? 'Ready to quote: core scope, dates, and ownership are verified.'
                : `Do not quote a fixed price yet — ${telemetry.p0Count} urgent P0 question(s) and ${counts.missing} missing decision(s) need client confirmation.`}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onSaveDraft(analysis)
                flashCopied(userSession ? 'Saved Edits to Database' : 'Saved Draft Locally')
              }}
            >
              {userSession ? 'Save to Cloud' : 'Save Draft'}
            </button>
          </div>
        </div>
      )}

      {analysis && (
        <div className="triage-grid">
          {/* LEFT PANE: IMMUTABLE ORIGINAL REQUEST */}
          <section className="glass-card pane-card">
            <div className="pane-header">
              <div>
                <span className="card-tag">LEFT PANE · QUOTE ANCHOR</span>
                <h3>Original Request</h3>
              </div>
              <span className="meta-chip">{analysis.latency_ms} ms</span>
            </div>

            <HighlightedSourceText
              text={analysis.processed_request}
              spans={analysis.quote_spans}
              activePointId={activePointId}
              onSelectSpan={id => {
                setActivePointId(id)
                setCenterTab('triage')
              }}
            />

            {analysis.pii_masked_count > 0 && (
              <div className="pii-notice">
                Masked <strong>{analysis.pii_masked_count}</strong> contact token(s) prior to
                inference.
              </div>
            )}

            <div className="legend-list">
              <div>
                <i className="dot emerald" />
                <span>Confirmed verbatim span ({counts.confirmed})</span>
              </div>
              <div>
                <i className="dot amber" />
                <span>Unclear / vague wording flagged ({counts.unclear})</span>
              </div>
              <div>
                <i className="dot crimson" />
                <span>Missing decisions locked ({counts.missing})</span>
              </div>
            </div>

            <div className="pane-sub-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenXai}>
                6-Axis Clarity XAI →
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenLab}>
                3D Verifier View →
              </button>
            </div>
          </section>

          {/* CENTER PANE: TRIAGE / EDITABLE BRIEF / CHECKLIST */}
          <section className="glass-card pane-card">
            <div className="pane-header">
              <div className="center-tabs">
                <button
                  type="button"
                  className={centerTab === 'triage' ? 'active' : ''}
                  onClick={() => setCenterTab('triage')}
                >
                  Triage ({analysis.triaged_points.length})
                </button>
                <button
                  type="button"
                  className={centerTab === 'brief' ? 'active' : ''}
                  onClick={() => setCenterTab('brief')}
                >
                  Editable Brief
                </button>
                <button
                  type="button"
                  className={centerTab === 'checklist' ? 'active' : ''}
                  onClick={() => setCenterTab('checklist')}
                >
                  Checklist ({analysis.deliverables_checklist.length})
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => copyText(buildFullMarkdown(), 'Copied Full Brief (Markdown)')}
              >
                Copy Brief
              </button>
            </div>

            {centerTab === 'triage' && (
              <>
                <div className="filter-pills">
                  {[
                    ['all', `All (${analysis.triaged_points.length})`],
                    ['confirmed', `Confirmed (${counts.confirmed})`],
                    ['unclear', `Unclear (${counts.unclear})`],
                    ['missing', `Missing (${counts.missing})`],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`filter-pill ${statusFilter === key ? 'active' : ''}`}
                      onClick={() => setStatusFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="points-scroll">
                  {filteredPoints.map(pt => (
                    <div
                      key={pt.id}
                      onClick={() => setActivePointId(pt.id)}
                      className={`point-card status-${pt.status} ${activePointId === pt.id ? 'is-focused' : ''}`}
                    >
                      <div className="point-top">
                        <span className={`status-badge ${pt.status}`}>{pt.status.toUpperCase()}</span>
                        <span className="axis-chip">{pt.axis.replace(/_/g, ' ')}</span>
                        <select
                          aria-label={`Change status for ${pt.title}`}
                          value={pt.status}
                          onChange={e => handlePointStatusChange(pt.id, e.target.value)}
                          onClick={e => e.stopPropagation()}
                          className="status-override-select"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="unclear">Unclear</option>
                          <option value="missing">Missing</option>
                        </select>
                      </div>
                      <h4>{pt.title}</h4>
                      <p>{pt.detail}</p>
                      {pt.quote && (
                        <div className="quote-cite-bar">
                          <span>Cite: “{pt.quote}”</span>
                          {pt.span_start !== null && (
                            <code>
                              [{pt.span_start}:{pt.span_end}]
                            </code>
                          )}
                        </div>
                      )}
                      {!pt.quote && pt.unsettled_decision && (
                        <div className="tbc-bar">Locked: To be confirmed</div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            {centerTab === 'brief' && (
              <div className="editable-brief-list">
                {[
                  ['project_summary', 'Project Summary'],
                  ['deliverables', 'Confirmed Deliverables'],
                  ['key_features', 'Confirmed Features'],
                  ['timeline', 'Timeline & Deadlines'],
                  ['content_and_ownership', 'Content & Asset Ownership'],
                  ['constraints_and_budget', 'Constraints & Budget'],
                  ['definition_of_done', 'Definition of Done'],
                ].map(([field, label]) => {
                  const val = analysis.draft_brief[field] || 'To be confirmed'
                  const isTbc = val.toLowerCase().includes('to be confirmed')
                  return (
                    <div key={field} className="brief-field-row">
                      <div className="brief-field-label">
                        <label htmlFor={`bf-${field}`}>{label}</label>
                        <span className={`tbc-indicator ${isTbc ? 'tbc' : 'ok'}`}>
                          {isTbc ? 'To be confirmed' : 'Confirmed'}
                        </span>
                      </div>
                      <input
                        id={`bf-${field}`}
                        type="text"
                        value={val}
                        onChange={e => handleBriefFieldChange(field, e.target.value)}
                      />
                    </div>
                  )
                })}
              </div>
            )}

            {centerTab === 'checklist' && (
              <div className="checklist-pane">
                <div className="checklist-items">
                  {analysis.deliverables_checklist.map(item => (
                    <div key={item.id} className={`chk-row ${item.status}`}>
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={() => handleToggleChecklist(item.id)}
                        aria-label={`Mark ${item.title}`}
                      />
                      <textarea
                        rows={3}
                        className="chk-title-input"
                        value={item.title}
                        onChange={e => handleEditChecklistTitle(item.id, e.target.value)}
                      />
                      <button
                        type="button"
                        className={`chk-status-btn ${item.status}`}
                        onClick={() => handleToggleChecklistStatus(item.id)}
                        title="Click to toggle Confirmed / To be confirmed"
                      >
                        {item.status === 'confirmed' ? 'CONFIRMED' : 'To be confirmed'}
                      </button>
                      <button
                        type="button"
                        className="chk-del-btn"
                        onClick={() => handleDeleteChecklist(item.id)}
                        title="Remove item"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <form className="inline-add-form" onSubmit={handleAddChecklist}>
                  <input
                    type="text"
                    value={newChecklistText}
                    onChange={e => setNewChecklistText(e.target.value)}
                    placeholder="Add deliverable checklist item..."
                  />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    + Add
                  </button>
                </form>
              </div>
            )}
          </section>

          {/* RIGHT PANE: CLARITY GAUGE & CLIENT QUESTIONS */}
          <section className="glass-card pane-card">
            <div className="pane-header">
              <div>
                <span className="card-tag gold-tag">RIGHT PANE · CLIENT HANDSHAKE</span>
                <h3>Scope Clarity &amp; Questions</h3>
              </div>
              <span
                className={`clarity-pill ${
                  analysis.clarity_score >= 75
                    ? 'high'
                    : analysis.clarity_score >= 40
                      ? 'mid'
                      : 'low'
                }`}
              >
                {analysis.clarity_score}%
              </span>
            </div>

            <div className="clarity-bar-wrap">
              <div className="clarity-bar-track">
                <div
                  className="clarity-bar-fill"
                  style={{ width: `${analysis.clarity_score}%` }}
                />
              </div>
              <small>{analysis.readiness_label}</small>
            </div>

            <div className="channel-tabs">
              {[
                ['whatsapp', 'WhatsApp'],
                ['email', 'Email'],
                ['plain', 'Plain List'],
              ].map(([ch, lbl]) => (
                <button
                  key={ch}
                  type="button"
                  className={channelFormat === ch ? 'active' : ''}
                  onClick={() => setChannelFormat(ch)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="questions-list">
              {analysis.client_questions.map((q, idx) => (
                <div key={q.id} className="question-card">
                  <div className="q-top">
                    <span className={`prio-badge ${q.priority}`}>{q.priority}</span>
                    <span className="axis-chip">{q.axis.replace(/_/g, ' ')}</span>
                    <button
                      type="button"
                      className="q-del-btn"
                      onClick={() => handleDeleteQuestion(q.id)}
                      title="Remove question"
                    >
                      ×
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={q.question}
                    aria-label={`Question ${idx + 1}`}
                    onChange={e => handleEditQuestion(q.id, e.target.value)}
                  />
                </div>
              ))}
            </div>

            <form className="inline-add-form" onSubmit={handleAddQuestion}>
              <input
                type="text"
                value={newQuestionText}
                onChange={e => setNewQuestionText(e.target.value)}
                placeholder="Add custom client question..."
              />
              <button type="submit" className="btn btn-secondary btn-sm">
                + Add
              </button>
            </form>

            <div className="export-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: '100%' }}
                onClick={() =>
                  copyText(
                    formattedBundle?.[channelFormat] || '',
                    `Copied ${channelFormat.toUpperCase()} Questions`,
                  )
                }
              >
                Copy Client Questions ({channelFormat})
              </button>
              <div className="export-row-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(buildFullMarkdown(), 'Copied Markdown Brief')}
                >
                  Copy Markdown
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={downloadJson}>
                  Download JSON
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </motion.div>
  )
}
