import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  API_BASE,
  DOMAIN_OPTIONS,
  SAMPLE_REQUESTS,
  formatQuestionsClient,
  recomputeDynamicReadiness,
} from '../data/samplesAndLexicon'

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
  domainOverride,
  setDomainOverride,
  loading,
  followUpLoading,
  analysis,
  userSession,
  dbInfo,
  focusedPointId,
  setFocusedPointId,
  onAnalyze,
  onFollowUpReply,
  onUpdateAnalysis,
  onSaveDraft,
  onOpenLab,
  onOpenXai,
  onOpenRadar,
  onOpenTraceability,
  onOpenHandover,
}) {
  const [centerTab, setCenterTab] = useState('triage') // 'triage' | 'brief' | 'checklist' | 'dod' | 'risks'
  const [statusFilter, setStatusFilter] = useState('all')
  const [activePointId, setActivePointId] = useState(null)
  const [channelFormat, setChannelFormat] = useState('whatsapp')
  const [questionTab, setQuestionTab] = useState('open') // 'open' | 'answered'
  const [copiedBanner, setCopiedBanner] = useState('')
  const [newChecklistText, setNewChecklistText] = useState('')
  const [newQuestionText, setNewQuestionText] = useState('')
  const [followUpText, setFollowUpText] = useState('')
  const [followUpLabel, setFollowUpLabel] = useState('WhatsApp Reply #2')
  const [newCriterionText, setNewCriterionText] = useState('')
  const [shareState, setShareState] = useState(null) // { token, share_url, share_path, status, sign_off }
  const [shareBusy, setShareBusy] = useState(false)

  useEffect(() => {
    if (focusedPointId) {
      setActivePointId(focusedPointId)
      setCenterTab('triage')
      setStatusFilter('all')
      setFocusedPointId?.(null)
    }
  }, [focusedPointId, setFocusedPointId])

  function applyMutation(mutatorFn) {
    if (!analysis) return
    const draft = typeof mutatorFn === 'function' ? mutatorFn(analysis) : mutatorFn
    onUpdateAnalysis(recomputeDynamicReadiness(draft))
  }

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
    setDomainOverride?.('')
    onAnalyze(sampleText, scrubPii, '')
  }

  function handleBriefFieldChange(field, value) {
    applyMutation(prev => ({
      ...prev,
      draft_brief: {
        ...prev.draft_brief,
        [field]: value,
      },
    }))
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
    applyMutation(prev => {
      const updatedPoints = prev.triaged_points.map(pt =>
        pt.id === id ? { ...pt, status: newStatus } : pt,
      )
      return {
        ...prev,
        triaged_points: updatedPoints,
        ...recomputeScores(updatedPoints, prev.axis_breakdown),
      }
    })
  }

  function handleToggleChecklist(id) {
    applyMutation(prev => ({
      ...prev,
      deliverables_checklist: prev.deliverables_checklist.map(c =>
        c.id === id ? { ...c, checked: !c.checked } : c,
      ),
    }))
  }

  function handleEditChecklistTitle(id, title) {
    applyMutation(prev => ({
      ...prev,
      deliverables_checklist: prev.deliverables_checklist.map(c =>
        c.id === id ? { ...c, title } : c,
      ),
    }))
  }

  function handleToggleChecklistStatus(id) {
    applyMutation(prev => ({
      ...prev,
      deliverables_checklist: prev.deliverables_checklist.map(c =>
        c.id === id
          ? { ...c, status: c.status === 'confirmed' ? 'to_be_confirmed' : 'confirmed' }
          : c,
      ),
    }))
  }

  function handleDeleteChecklist(id) {
    applyMutation(prev => ({
      ...prev,
      deliverables_checklist: prev.deliverables_checklist.filter(c => c.id !== id),
    }))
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
    applyMutation(prev => {
      const updated = prev.client_questions.map(q =>
        q.id === id ? { ...q, question } : q,
      )
      return {
        ...prev,
        client_questions: updated,
        formatted_questions: formatQuestionsClient(updated.filter(q => q.status !== 'answered')),
      }
    })
  }

  function handleDeleteQuestion(id) {
    applyMutation(prev => {
      const updated = prev.client_questions.filter(q => q.id !== id)
      return {
        ...prev,
        client_questions: updated,
        formatted_questions: formatQuestionsClient(updated.filter(q => q.status !== 'answered')),
      }
    })
  }

  function handleReorderQuestion(id, dir) {
    applyMutation(prev => {
      const idx = prev.client_questions.findIndex(q => q.id === id)
      const target = idx + dir
      if (idx === -1 || target < 0 || target >= prev.client_questions.length) return prev
      const copy = [...prev.client_questions]
      const [item] = copy.splice(idx, 1)
      copy.splice(target, 0, item)
      return {
        ...prev,
        client_questions: copy,
        formatted_questions: formatQuestionsClient(copy.filter(q => q.status !== 'answered')),
      }
    })
  }

  function handleToggleQuestionStatus(id) {
    applyMutation(prev => {
      const updated = prev.client_questions.map(q =>
        q.id === id
          ? {
              ...q,
              status: q.status === 'answered' ? 'unanswered' : 'answered',
              answered_by_quote: q.status === 'answered' ? null : (q.answered_by_quote || 'Marked verified by builder'),
            }
          : q,
      )
      return {
        ...prev,
        client_questions: updated,
        formatted_questions: formatQuestionsClient(updated.filter(q => q.status !== 'answered')),
      }
    })
  }

  function handleAddQuestion(e) {
    e.preventDefault()
    if (!analysis || !newQuestionText.trim()) return
    applyMutation(prev => {
      const updated = [
        ...prev.client_questions,
        {
          id: `q-user-${Date.now()}`,
          priority: 'P1',
          axis: 'deliverables',
          question: newQuestionText.trim(),
          reason: 'Added manually by builder',
          topic_group: 'Manual Follow-Up',
          why_it_matters: 'Custom clarification required before development kickoff.',
          blocks_execution: false,
          status: 'unanswered',
        },
      ]
      return {
        ...prev,
        client_questions: updated,
        formatted_questions: formatQuestionsClient(updated.filter(q => q.status !== 'answered')),
      }
    })
    setNewQuestionText('')
  }

  function handleSetCriterionStatus(id, status) {
    applyMutation(prev => ({
      ...prev,
      acceptance_criteria: (prev.acceptance_criteria || []).map(ac =>
        ac.id === id ? { ...ac, status } : ac,
      ),
    }))
  }

  function handleEditCriterion(id, criterion) {
    applyMutation(prev => ({
      ...prev,
      acceptance_criteria: (prev.acceptance_criteria || []).map(ac =>
        ac.id === id ? { ...ac, criterion } : ac,
      ),
    }))
  }

  function handleAddCriterion(e) {
    e.preventDefault()
    if (!analysis || !newCriterionText.trim()) return
    applyMutation(prev => ({
      ...prev,
      acceptance_criteria: [
        ...(prev.acceptance_criteria || []),
        {
          id: `ac-user-${Date.now()}`,
          requirement_id: 'CUSTOM',
          requirement_title: 'Builder-added deliverable gate',
          source_quote: null,
          criterion: newCriterionText.trim(),
          status: 'Pending',
        },
      ],
    }))
    setNewCriterionText('')
  }

  function handleToggleRiskStatus(id) {
    applyMutation(prev => ({
      ...prev,
      risk_predictions: (prev.risk_predictions || []).map(r =>
        r.id === id ? { ...r, status: r.status === 'open' ? 'mitigated' : 'open' } : r,
      ),
    }))
  }

  async function handleSubmitFollowUp(e) {
    e.preventDefault()
    if (!followUpText.trim() || !onFollowUpReply) return
    await onFollowUpReply(followUpText.trim(), followUpLabel.trim() || 'Client Reply')
    setFollowUpText('')
    flashCopied('Merged Client Reply & Updated Clarity')
  }

  async function handleCreateShareLink() {
    if (!analysis || shareBusy) return
    setShareBusy(true)
    try {
      const res = await fetch(`${API_BASE}/api/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis,
          client_name: 'Client',
          project_title: analysis.domain_assessment?.domain_label || 'Project Brief Review',
          builder_note: 'Please confirm open questions and approve the verified scope below.',
        }),
      })
      if (!res.ok) throw new Error('Share link failed')
      const data = await res.json()
      const fullUrl = `${window.location.origin}${data.share_path}`
      setShareState({ ...data, share_url: fullUrl })
      await copyText(fullUrl, 'Copied Shareable Client Link!')
    } catch {
      flashCopied('Share link needs the live FastAPI backend')
    } finally {
      setShareBusy(false)
    }
  }

  async function handleSyncShareLink() {
    if (!shareState?.token || shareBusy) return
    setShareBusy(true)
    try {
      const res = await fetch(`${API_BASE}/api/share/${encodeURIComponent(shareState.token)}/sync`)
      if (!res.ok) throw new Error('Sync failed')
      const data = await res.json()
      setShareState(prev => ({ ...prev, status: data.status, sign_off: data.sign_off, responses_count: data.responses_count }))
      if (data.analysis) {
        onUpdateAnalysis(recomputeDynamicReadiness(data.analysis))
      }
      flashCopied(
        data.status === 'signed_off'
          ? 'Synced! Client SIGNED OFF this brief'
          : `Synced (${data.responses_count || 0} client reply(s))`,
      )
    } catch {
      flashCopied('Unable to sync share link right now')
    } finally {
      setShareBusy(false)
    }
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

  const openQuestionsForExport = useMemo(
    () => (analysis ? analysis.client_questions.filter(q => q.status !== 'answered') : []),
    [analysis],
  )
  const formattedBundle = analysis ? formatQuestionsClient(openQuestionsForExport) : null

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

        <div className="domain-ribbon">
          <div className="domain-ribbon-info">
            <span className="card-tag" style={{ marginBottom: 2 }}>
              DOMAIN-ADAPTIVE RUBRIC
            </span>
            <small>
              {analysis?.domain_assessment
                ? `Auto-detected: ${analysis.domain_assessment.domain_label} (${Math.round(analysis.domain_assessment.confidence * 100)}%)`
                : 'Select or auto-detect client project domain'}
            </small>
          </div>
          <div className="domain-ribbon-select">
            <label htmlFor="domain-select">Domain Rubric:</label>
            <select
              id="domain-select"
              value={domainOverride || ''}
              onChange={e => {
                const nextDom = e.target.value || ''
                setDomainOverride?.(nextDom)
                onAnalyze(rawInput, scrubPii, nextDom)
              }}
            >
              <option value="">
                Auto ({analysis?.domain_assessment?.detected_domain?.replace(/_/g, ' ') || 'Smart Detect'})
              </option>
              {DOMAIN_OPTIONS.map(opt => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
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
          {/* LEFT PANE: IMMUTABLE ORIGINAL REQUEST + HINGLISH + MULTI-TURN CONVERSATION */}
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

            {(analysis.hinglish_matches || []).length > 0 && (
              <div className="hinglish-box">
                <div className="hinglish-box-head">
                  <span className="card-tag gold-tag" style={{ marginBottom: 0 }}>
                    REGIONAL CODE-MIXED NLP ({analysis.hinglish_matches.length})
                  </span>
                  <small>5 Indian languages · Original quotes preserved</small>
                </div>
                <div className="hinglish-pills">
                  {analysis.hinglish_matches.map(hm => (
                    <div key={hm.id} className="hinglish-pill">
                      <span className="lang-pill">{hm.language || 'Hinglish'}</span>
                      <code>“{hm.original_quote}”</code>
                      <span>→ {hm.normalized_meaning}</span>
                    </div>
                  ))}
                </div>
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

            {/* MULTI-TURN CLIENT REPLY COMPOSER & HISTORY */}
            <div className="followup-panel">
              <div className="followup-head">
                <span className="card-tag" style={{ marginBottom: 0 }}>
                  MULTI-TURN CLIENT REPLY
                </span>
                <small>Turns: {(analysis.conversation_turns || []).length || 1}</small>
              </div>
              <form onSubmit={handleSubmitFollowUp} className="followup-form">
                <input
                  type="text"
                  value={followUpLabel}
                  onChange={e => setFollowUpLabel(e.target.value)}
                  placeholder="Turn label (e.g., WhatsApp Reply #2)"
                  className="followup-label-input"
                />
                <textarea
                  rows={2}
                  value={followUpText}
                  onChange={e => setFollowUpText(e.target.value)}
                  placeholder="Paste client's reply here to verify answers and auto-resolve open P0/P1 questions..."
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={followUpLoading || !followUpText.trim()}
                >
                  {followUpLoading ? 'Verifying Reply…' : 'Verify & Merge Client Reply →'}
                </button>
              </form>

              {(analysis.conversation_turns || []).length > 1 && (
                <div className="turns-history">
                  {analysis.conversation_turns.slice(1).map(turn => (
                    <div key={turn.turn_index} className="turn-card">
                      <div className="turn-card-top">
                        <strong>
                          Turn #{turn.turn_index} · {turn.label}
                        </strong>
                        <span className="status-badge confirmed">Clarity {turn.clarity_after}%</span>
                      </div>
                      <p className="turn-quote">“{turn.processed_message}”</p>
                      <small>
                        {turn.resolved_questions.length > 0
                          ? `Auto-resolved ${turn.resolved_questions.length} question(s)`
                          : 'No open questions concretely answered — zero unverified promotions.'}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pane-sub-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenRadar}>
                Conflicts ({(analysis.contradictions || []).filter(c => c.status === 'open').length}) &amp; Radar →
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenTraceability}>
                Traceability Matrix →
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenXai}>
                Readiness &amp; XAI →
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenLab}>
                3D Core View →
              </button>
            </div>
          </section>

          {/* CENTER PANE: TRIAGE / EDITABLE BRIEF / CHECKLIST / DOD / RISKS */}
          <section className="glass-card pane-card">
            <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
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
                  Brief
                </button>
                <button
                  type="button"
                  className={centerTab === 'checklist' ? 'active' : ''}
                  onClick={() => setCenterTab('checklist')}
                >
                  Checklist ({analysis.deliverables_checklist.length})
                </button>
                <button
                  type="button"
                  className={centerTab === 'dod' ? 'active' : ''}
                  onClick={() => setCenterTab('dod')}
                >
                  DoD ({(analysis.acceptance_criteria || []).length})
                </button>
                <button
                  type="button"
                  className={centerTab === 'risks' ? 'active' : ''}
                  onClick={() => setCenterTab('risks')}
                >
                  Complexity &amp; Risks
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copyText(buildFullMarkdown(), 'Copied Full Brief (Markdown)')}
                >
                  Copy Brief
                </button>
                {onOpenHandover && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenHandover}>
                    Handover ↗
                  </button>
                )}
              </div>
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
                        {pt.newly_resolved && (
                          <span className="turn-resolved-pill">Turn #{pt.turn_index} Resolved</span>
                        )}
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
                      {pt.normalized_meaning && (
                        <div className="hinglish-meaning-note">
                          Normalized Hinglish: <strong>{pt.normalized_meaning}</strong>
                        </div>
                      )}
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
                        rows={2}
                        className="chk-title-input"
                        value={item.title}
                        onChange={e => handleEditChecklistTitle(item.id, e.target.value)}
                      />
                      {item.resolved_in_turn && (
                        <span className="turn-resolved-pill">T{item.resolved_in_turn}</span>
                      )}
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

            {centerTab === 'dod' && (
              <div className="checklist-pane">
                <div className="dod-banner">
                  <small>
                    Every measurable acceptance criterion starts <strong>Pending</strong>. Verify manually after real testing.
                  </small>
                </div>
                <div className="points-scroll">
                  {(analysis.acceptance_criteria || []).map(ac => (
                    <div key={ac.id} className={`point-card status-${ac.status === 'Verified' ? 'confirmed' : ac.status === 'Pending' ? 'unclear' : 'missing'}`}>
                      <div className="point-top">
                        <span className={`status-badge ${ac.status === 'Verified' ? 'confirmed' : ac.status === 'Pending' ? 'unclear' : 'missing'}`}>
                          {ac.status.toUpperCase()}
                        </span>
                        <span className="axis-chip">{ac.requirement_title}</span>
                      </div>
                      <textarea
                        rows={2}
                        className="dod-criterion-input"
                        value={ac.criterion}
                        onChange={e => handleEditCriterion(ac.id, e.target.value)}
                      />
                      <div className="dod-actions-row">
                        {ac.source_quote && <code>Cite: “{ac.source_quote}”</code>}
                        <div className="dod-btn-group">
                          {['Pending', 'Verified', 'Not Applicable'].map(st => (
                            <button
                              key={st}
                              type="button"
                              className={`dod-st-btn ${ac.status === st ? 'active' : ''}`}
                              onClick={() => handleSetCriterionStatus(ac.id, st)}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <form className="inline-add-form" onSubmit={handleAddCriterion}>
                  <input
                    type="text"
                    value={newCriterionText}
                    onChange={e => setNewCriterionText(e.target.value)}
                    placeholder="Add measurable acceptance criterion..."
                  />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    + Criterion
                  </button>
                </form>
              </div>
            )}

            {centerTab === 'risks' && (
              <div className="points-scroll">
                {analysis.complexity_report && (
                  <div className="complexity-card">
                    <div className="point-top">
                      <span className="status-badge unclear">
                        COMPLEXITY: {analysis.complexity_report.complexity_level.toUpperCase()}
                      </span>
                      <span className="axis-chip">
                        Completeness: {analysis.complexity_report.completeness_pct}%
                      </span>
                    </div>
                    <div className="complexity-metrics-grid">
                      <div><small>Features</small><strong>{analysis.complexity_report.feature_count}</strong></div>
                      <div><small>Integrations</small><strong>{analysis.complexity_report.integration_count}</strong></div>
                      <div><small>Tech Deps</small><strong>{analysis.complexity_report.dependency_count}</strong></div>
                      <div><small>Security Surface</small><strong>{analysis.complexity_report.security_surface_count}</strong></div>
                      <div><small>User Roles</small><strong>{analysis.complexity_report.estimated_role_count}</strong></div>
                      <div><small>Unresolved</small><strong>{analysis.complexity_report.unresolved_count}</strong></div>
                    </div>
                    <p className="complexity-disclaimer">
                      {analysis.complexity_report.estimation_disclaimer}
                    </p>
                  </div>
                )}

                {(analysis.risk_predictions || []).map(r => (
                  <div key={r.id} className={`point-card status-${r.status === 'mitigated' ? 'confirmed' : r.severity === 'critical' || r.severity === 'high' ? 'missing' : 'unclear'}`}>
                    <div className="point-top">
                      <span className={`status-badge ${r.status === 'mitigated' ? 'confirmed' : 'missing'}`}>
                        {r.severity.toUpperCase()} · {r.status.toUpperCase()}
                      </span>
                      <span className="axis-chip">Heuristic Rule</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ marginLeft: 'auto' }}
                        onClick={() => handleToggleRiskStatus(r.id)}
                      >
                        {r.status === 'open' ? 'Mark Mitigated' : 'Reopen'}
                      </button>
                    </div>
                    <h4>{r.category}</h4>
                    <p>{r.supporting_evidence}</p>
                    <div className="quote-cite-bar">
                      <span>Mitigation: {r.recommended_mitigation}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* RIGHT PANE: CLARITY GAUGE & QUESTION QUALITY INTELLIGENCE */}
          <section className="glass-card pane-card">
            <div className="pane-header">
              <div>
                <span className="card-tag gold-tag">RIGHT PANE · CLIENT HANDSHAKE</span>
                <h3>Scope Readiness &amp; Questions</h3>
              </div>
              <span
                className={`clarity-pill ${
                  (analysis.readiness_report?.overall_score ?? analysis.clarity_score) >= 75
                    ? 'high'
                    : (analysis.readiness_report?.overall_score ?? analysis.clarity_score) >= 40
                      ? 'mid'
                      : 'low'
                }`}
              >
                {analysis.readiness_report?.overall_score ?? analysis.clarity_score}%
              </span>
            </div>

            <div className="clarity-bar-wrap">
              <div className="clarity-bar-track">
                <div
                  className="clarity-bar-fill"
                  style={{ width: `${analysis.readiness_report?.overall_score ?? analysis.clarity_score}%` }}
                />
              </div>
              <small>{analysis.readiness_report?.readiness_label || analysis.readiness_label}</small>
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

            <div className="filter-pills" style={{ marginBottom: 8 }}>
              <button
                type="button"
                className={`filter-pill ${questionTab === 'open' ? 'active' : ''}`}
                onClick={() => setQuestionTab('open')}
              >
                Open ({analysis.client_questions.filter(q => q.status !== 'answered').length})
              </button>
              <button
                type="button"
                className={`filter-pill ${questionTab === 'answered' ? 'active' : ''}`}
                onClick={() => setQuestionTab('answered')}
              >
                Answered ({analysis.client_questions.filter(q => q.status === 'answered').length})
              </button>
            </div>

            <div className="questions-list">
              {analysis.client_questions
                .filter(q => (questionTab === 'answered' ? q.status === 'answered' : q.status !== 'answered'))
                .map((q, idx) => (
                  <div key={q.id} className={`question-card ${q.status === 'answered' ? 'is-answered' : ''}`}>
                    <div className="q-top">
                      <span className={`prio-badge ${q.priority}`}>{q.priority}</span>
                      <span className="axis-chip">{q.topic_group || q.axis.replace(/_/g, ' ')}</span>
                      {q.blocks_execution && q.status !== 'answered' && (
                        <span className="blocker-chip">BLOCKER</span>
                      )}
                      <div className="q-controls">
                        <button type="button" onClick={() => handleReorderQuestion(q.id, -1)} title="Move up">↑</button>
                        <button type="button" onClick={() => handleReorderQuestion(q.id, 1)} title="Move down">↓</button>
                        <button
                          type="button"
                          onClick={() => handleToggleQuestionStatus(q.id)}
                          title={q.status === 'answered' ? 'Reopen question' : 'Mark answered'}
                        >
                          {q.status === 'answered' ? '↺' : '✓'}
                        </button>
                        <button
                          type="button"
                          className="q-del-btn"
                          onClick={() => handleDeleteQuestion(q.id)}
                          title="Remove question"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={q.question}
                      aria-label={`Question ${idx + 1}`}
                      onChange={e => handleEditQuestion(q.id, e.target.value)}
                    />
                    {q.why_it_matters && (
                      <small className="q-why-note">Why it matters: {q.why_it_matters}</small>
                    )}
                    {q.answered_by_quote && (
                      <div className="q-answered-bar">
                        Resolved {q.answered_in_turn ? `(Turn #${q.answered_in_turn})` : ''}: “{q.answered_by_quote}”
                      </div>
                    )}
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

            {/* ROUND 3 IMPROVEMENT #1: SHAREABLE CLIENT SIGN-OFF LINK */}
            <div className="share-box-studio">
              <div className="share-box-head">
                <span className="card-tag gold-tag" style={{ marginBottom: 0 }}>
                  SHAREABLE CLIENT LINK
                </span>
                {shareState && (
                  <span className={`status-badge ${shareState.status === 'signed_off' ? 'confirmed' : 'unclear'}`}>
                    {shareState.status === 'signed_off' ? 'SIGNED OFF' : shareState.status === 'client_replied' ? 'REPLIED' : 'AWAITING'}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ width: '100%' }}
                disabled={shareBusy}
                onClick={handleCreateShareLink}
              >
                {shareBusy ? 'Creating Link…' : shareState ? 'Regenerate Client Clarification Link' : 'Generate Shareable Client Link →'}
              </button>
              {shareState?.share_url && (
                <div className="share-link-actions">
                  <input type="text" readOnly value={shareState.share_url} className="share-mini-input" />
                  <div className="export-row-2">
                    <a href={shareState.share_path} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                      Open Portal ↗
                    </a>
                    <button type="button" className="btn btn-primary btn-sm" disabled={shareBusy} onClick={handleSyncShareLink}>
                      Sync Replies
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </motion.div>
  )
}
