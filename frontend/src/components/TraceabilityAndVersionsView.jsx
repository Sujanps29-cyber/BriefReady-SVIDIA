import { useState } from 'react'
import { motion } from 'framer-motion'

export default function TraceabilityAndVersionsView({
  analysis,
  compareLoading,
  onCompareScope,
  onUpdateAnalysis,
  onJumpToQuote,
  onBack,
}) {
  const [statusFilter, setStatusFilter] = useState('all')
  const [revisedInput, setRevisedInput] = useState('')
  const [selectedLeftV, setSelectedLeftV] = useState(0)
  const [selectedRightV, setSelectedRightV] = useState(Math.max(0, (analysis?.versions?.length || 1) - 1))
  const [banner, setBanner] = useState('')

  if (!analysis) {
    return (
      <div className="glass-card empty-state">
        <h3>No Active Brief Yet</h3>
        <p>Run an initial analysis in Studio to build the Traceability Matrix, compare scope changes, and inspect versions.</p>
        <button type="button" className="btn btn-primary" onClick={onBack}>
          ← Open Studio
        </button>
      </div>
    )
  }

  const rows = analysis.traceability_matrix || []
  const filteredRows =
    statusFilter === 'all' ? rows : rows.filter(r => r.verification_status === statusFilter)
  const versions = analysis.versions || []
  const leftVersion = versions[Math.min(selectedLeftV, Math.max(0, versions.length - 1))]
  const rightVersion = versions[Math.min(selectedRightV, Math.max(0, versions.length - 1))]

  function handleSaveManualSnapshot() {
    const nextNum = versions.length + 1
    const snap = {
      version_id: `v${nextNum}.0`,
      label: `v${nextNum}.0 — Manual Checkpoint`,
      timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
      clarity_score: analysis.readiness_report?.overall_score ?? analysis.clarity_score,
      note: 'Manually saved checkpoint after team edits/reviews.',
      draft_brief: { ...analysis.draft_brief },
      confirmed_items: analysis.triaged_points.filter(p => p.status === 'confirmed').map(p => p.title),
      unclear_items: analysis.triaged_points.filter(p => p.status === 'unclear').map(p => p.title),
      missing_items: analysis.triaged_points.filter(p => p.status === 'missing').map(p => p.title),
      resolved_questions_count: analysis.client_questions.filter(q => q.status === 'answered').length,
    }
    onUpdateAnalysis({
      ...analysis,
      versions: [...versions, snap],
      activity_timeline: [
        ...(analysis.activity_timeline || []),
        { timestamp: snap.timestamp, action: 'Saved Snapshot', detail: snap.label },
      ],
    })
    setSelectedRightV(versions.length)
    setBanner(`Saved ${snap.label}`)
    window.setTimeout(() => setBanner(''), 2500)
  }

  function handleRestoreVersion(snap) {
    if (!snap) return
    const nextNum = versions.length + 1
    const restoreStamp = new Date().toISOString().slice(11, 16) + ' UTC'
    onUpdateAnalysis({
      ...analysis,
      draft_brief: { ...snap.draft_brief },
      activity_timeline: [
        ...(analysis.activity_timeline || []),
        {
          timestamp: restoreStamp,
          action: 'Restored Version',
          detail: `Restored editable Draft Brief fields from ${snap.label} (v${nextNum}.0 log preserved original client request).`,
        },
      ],
    })
    setBanner(`Restored Draft Brief from ${snap.label}`)
    window.setTimeout(() => setBanner(''), 2500)
  }

  async function handleRunCompare(e) {
    e.preventDefault()
    if (!revisedInput.trim()) return
    await onCompareScope(revisedInput.trim())
    setBanner('Scope Comparison Updated')
    window.setTimeout(() => setBanner(''), 2500)
  }

  const diff = analysis.scope_diff

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.28 }}
      className="subview-stack"
    >
      <div className="glass-card subview-hero">
        <div>
          <span className="card-tag">TRACEABILITY MATRIX · SCOPE DIFF · VERSION CONTROL</span>
          <h2>Requirement-to-Quote Matrix &amp; Version History</h2>
          <p>
            Every requirement links back to its verbatim quote, `[start:end]` offset, open questions,
            acceptance criteria, dependencies, and risk items — plus full scope diffing and version snapshots.
          </p>
        </div>
        <div className="subview-stats-pills">
          <div className="stat-mini">
            <small>MAPPED REQS</small>
            <strong>{rows.length}</strong>
          </div>
          <div className="stat-mini">
            <small>VERSIONS</small>
            <strong>{versions.length}</strong>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← Studio
          </button>
        </div>
      </div>

      {banner && <div className="toast-pill">✓ {banner}</div>}

      {/* FEATURE TRACEABILITY MATRIX */}
      <section className="glass-card">
        <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="card-tag" style={{ marginBottom: 4 }}>
              CAPABILITY #14 · FEATURE TRACEABILITY MATRIX
            </span>
            <h3>End-to-End Requirement Provenance ({filteredRows.length})</h3>
          </div>
          <div className="filter-pills">
            {['all', 'confirmed', 'unclear', 'missing'].map(st => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="trace-table-scroll">
          <table className="trace-table">
            <thead>
              <tr>
                <th>Req ID</th>
                <th>Status</th>
                <th>Extracted Requirement</th>
                <th>Original Verbatim Quote &amp; Span</th>
                <th>Linked Questions / DoD / Deps / Risks</th>
                <th>Navigate</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => {
                const ptMatch = analysis.triaged_points.find(
                  p => p.quote && row.original_quote && p.quote === row.original_quote && p.axis === row.axis,
                )
                return (
                  <tr key={`${row.requirement_id}-${idx}`}>
                    <td><code>{row.requirement_id}</code></td>
                    <td>
                      <span className={`status-badge ${row.verification_status}`}>
                        {row.verification_status.toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <strong>{row.extracted_requirement}</strong>
                      <div className="trace-axis-sub">{row.axis.replace(/_/g, ' ')}</div>
                    </td>
                    <td>
                      {row.original_quote ? (
                        <div className="trace-quote-cell">
                          <span>“{row.original_quote}”</span>
                          <code>[{row.span_start}:{row.span_end}]</code>
                        </div>
                      ) : (
                        <span className="tbc-chip">To be confirmed (No Quote)</span>
                      )}
                    </td>
                    <td>
                      <div className="trace-links-wrap">
                        {row.related_question_ids.map(q => <span key={q} className="axis-chip">{q}</span>)}
                        {row.related_criteria_ids.map(c => <span key={c} className="axis-chip">{c}</span>)}
                        {row.related_dependencies.map(d => <span key={d} className="blocker-chip">{d}</span>)}
                        {row.related_risk_ids.map(r => <span key={r} className="axis-chip">{r}</span>)}
                        {!row.related_question_ids.length && !row.related_criteria_ids.length && !row.related_dependencies.length && !row.related_risk_ids.length && (
                          <small>Baseline verified</small>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onJumpToQuote(ptMatch?.id || null)}
                      >
                        Locate Quote →
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* SCOPE CHANGE COMPARISON ENGINE */}
      <section className="glass-card">
        <div className="pane-header">
          <div>
            <span className="card-tag gold-tag" style={{ marginBottom: 4 }}>
              CAPABILITY #8 · SCOPE CHANGE &amp; CREEP DETECTOR
            </span>
            <h3>Compare Revised Requirement Against Current Brief</h3>
          </div>
        </div>

        <form onSubmit={handleRunCompare} className="scope-compare-form">
          <textarea
            rows={3}
            value={revisedInput}
            onChange={e => setRevisedInput(e.target.value)}
            placeholder="Paste a revised or expanded client request here to compare added, removed, or modified requirements & scope creep..."
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={compareLoading || !revisedInput.trim()}
          >
            {compareLoading ? 'Comparing Scope…' : 'Compare Revised Request Against Brief →'}
          </button>
        </form>

        {diff && (
          <div className="scope-diff-box">
            <div className="diff-summary-head">
              <strong>{diff.summary}</strong>
              <span className={`clarity-pill ${diff.score_delta >= 0 ? 'high' : 'low'}`}>
                {diff.score_delta >= 0 ? `+${diff.score_delta}` : diff.score_delta}% Clarity
              </span>
            </div>

            {diff.scope_creep_warnings.length > 0 && (
              <div className="scope-creep-alert">
                <strong>Scope Creep Alerts:</strong> {diff.scope_creep_warnings.join(' · ')}
              </div>
            )}

            <div className="diff-tri-grid">
              <div className="diff-col added">
                <h4>Added Requirements ({diff.added_requirements.length})</h4>
                <ul>
                  {diff.added_requirements.length ? diff.added_requirements.map((item, i) => <li key={i}>+ {item}</li>) : <li>None</li>}
                </ul>
              </div>
              <div className="diff-col removed">
                <h4>Removed Requirements ({diff.removed_requirements.length})</h4>
                <ul>
                  {diff.removed_requirements.length ? diff.removed_requirements.map((item, i) => <li key={i}>- {item}</li>) : <li>None</li>}
                </ul>
              </div>
              <div className="diff-col modified">
                <h4>Constraint &amp; Timeline Shifts ({diff.constraint_shifts.length})</h4>
                <ul>
                  {diff.constraint_shifts.length ? diff.constraint_shifts.map((item, i) => <li key={i}>~ {item}</li>) : <li>No shift</li>}
                </ul>
              </div>
            </div>

            {diff.side_by_side.length > 0 && (
              <div className="side-by-side-list">
                {diff.side_by_side.map((row, idx) => (
                  <div key={idx} className="side-row">
                    <strong>{row.field}</strong>
                    <div><span>Before:</span> {row.before}</div>
                    <div><span>After:</span> {row.after}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* BRIEF VERSION CONTROL & TIMELINE */}
      <section className="glass-card">
        <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="card-tag" style={{ marginBottom: 4 }}>
              CAPABILITY #12 · BRIEF VERSION CONTROL &amp; ACTIVITY TIMELINE
            </span>
            <h3>Snapshots, Version Diff &amp; Original Request Lock</h3>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveManualSnapshot}>
            + Save New Version Snapshot
          </button>
        </div>

        <div className="version-compare-selectors">
          <div>
            <label htmlFor="v-left">Baseline Version:</label>
            <select id="v-left" value={selectedLeftV} onChange={e => setSelectedLeftV(Number(e.target.value))}>
              {versions.map((v, idx) => (
                <option key={v.version_id} value={idx}>{v.label} ({v.clarity_score}%)</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="v-right">Target Version:</label>
            <select id="v-right" value={selectedRightV} onChange={e => setSelectedRightV(Number(e.target.value))}>
              {versions.map((v, idx) => (
                <option key={v.version_id} value={idx}>{v.label} ({v.clarity_score}%)</option>
              ))}
            </select>
          </div>
        </div>

        {leftVersion && rightVersion && (
          <div className="version-diff-grid">
            <div className="version-card">
              <div className="point-top">
                <strong>{leftVersion.label}</strong>
                <span className="status-badge unclear">{leftVersion.clarity_score}% Clarity</span>
              </div>
              <small>{leftVersion.timestamp} · {leftVersion.note}</small>
              <p><strong>Deliverables:</strong> {leftVersion.draft_brief.deliverables}</p>
              <p><strong>Features:</strong> {leftVersion.draft_brief.key_features}</p>
              <p><strong>Timeline:</strong> {leftVersion.draft_brief.timeline}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleRestoreVersion(leftVersion)}
              >
                Restore This Version
              </button>
            </div>
            <div className="version-card">
              <div className="point-top">
                <strong>{rightVersion.label}</strong>
                <span className="status-badge confirmed">{rightVersion.clarity_score}% Clarity</span>
              </div>
              <small>{rightVersion.timestamp} · {rightVersion.note}</small>
              <p><strong>Deliverables:</strong> {rightVersion.draft_brief.deliverables}</p>
              <p><strong>Features:</strong> {rightVersion.draft_brief.key_features}</p>
              <p><strong>Timeline:</strong> {rightVersion.draft_brief.timeline}</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleRestoreVersion(rightVersion)}
              >
                Restore This Version
              </button>
            </div>
          </div>
        )}

        <div className="activity-timeline-box">
          <h4>Chronological Activity Timeline</h4>
          {(analysis.activity_timeline || []).map((ev, i) => (
            <div key={i} className="timeline-item">
              <code>{ev.timestamp}</code>
              <strong>{ev.action}</strong>
              <span>{ev.detail}</span>
            </div>
          ))}
        </div>
      </section>
    </motion.div>
  )
}
