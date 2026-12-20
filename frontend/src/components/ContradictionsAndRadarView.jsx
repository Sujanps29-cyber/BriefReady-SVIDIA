import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { recomputeDynamicReadiness } from '../data/samplesAndLexicon'

function InteractiveDependencyGraph({ radar }) {
  const [selectedNode, setSelectedNode] = useState(null)

  const layout = useMemo(() => {
    const nodes = radar?.nodes || []
    const edges = radar?.edges || []
    if (!nodes.length) return { positioned: [], edges: [], width: 920, height: 340 }

    const features = nodes.filter(n => n.node_type === 'feature')
    const mand = nodes.filter(n => n.node_type === 'mandatory_dep')
    const opt = nodes.filter(n => n.node_type === 'optional_dep')

    const maxRows = Math.max(features.length, mand.length, opt.length, 1)
    const height = Math.max(340, maxRows * 62 + 60)
    const width = 940

    const posMap = {}
    const placeCol = (list, x) => {
      const gap = height / (list.length + 1)
      return list.map((n, idx) => {
        const y = gap * (idx + 1)
        const item = { ...n, x, y }
        posMap[n.id] = item
        return item
      })
    }

    const positioned = [
      ...placeCol(features, 145),
      ...placeCol(mand, 480),
      ...placeCol(opt, 800),
    ]

    return { positioned, edges, posMap, width, height }
  }, [radar])

  if (!radar || !radar.items || radar.items.length === 0) {
    return (
      <div className="empty-state">
        <h3>No Complex Hidden Dependencies Detected</h3>
        <p>
          Try analyzing a request with online payments, user login, file uploads, real-time chat,
          location tracking, or an admin dashboard to inspect the full technical dependency graph.
        </p>
      </div>
    )
  }

  return (
    <div className="dep-graph-wrap">
      <div className="dep-graph-legend">
        <span><i className="dot sky" /> Requested Feature ({radar.items.length})</span>
        <span><i className="dot crimson" /> Mandatory Infra ({radar.total_mandatory})</span>
        <span><i className="dot amber" /> Optional Recommendation ({radar.total_optional})</span>
      </div>

      <div className="dep-svg-scroll">
        <svg
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="dep-svg"
          role="img"
          aria-label="Interactive Hidden Technical Dependency Graph"
        >
          <text x="145" y="24" textAnchor="middle" className="svg-col-head">CLIENT FEATURES</text>
          <text x="480" y="24" textAnchor="middle" className="svg-col-head">MANDATORY INFRASTRUCTURE</text>
          <text x="800" y="24" textAnchor="middle" className="svg-col-head">RECOMMENDED ADD-ONS</text>

          {layout.edges.map((e, i) => {
            const s = layout.posMap[e.source_id]
            const t = layout.posMap[e.target_id]
            if (!s || !t) return null
            const active = selectedNode && (selectedNode.id === s.id || selectedNode.id === t.id)
            const stroke =
              e.kind === 'mandatory'
                ? active ? '#FB7185' : 'rgba(244, 63, 94, 0.55)'
                : active ? '#FCD34D' : 'rgba(245, 158, 11, 0.42)'
            return (
              <path
                key={`${e.source_id}-${e.target_id}-${i}`}
                d={`M ${s.x + 88} ${s.y} C ${(s.x + t.x) / 2} ${s.y}, ${(s.x + t.x) / 2} ${t.y}, ${t.x - 95} ${t.y}`}
                fill="none"
                stroke={stroke}
                strokeWidth={active ? 2.6 : 1.5}
                strokeDasharray={e.kind === 'optional' ? '5 4' : undefined}
              />
            )
          })}

          {layout.positioned.map(n => {
            const isSel = selectedNode?.id === n.id
            const cls =
              n.node_type === 'feature'
                ? 'node-feature'
                : n.node_type === 'mandatory_dep'
                  ? 'node-mandatory'
                  : 'node-optional'
            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onClick={() => setSelectedNode(n)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x="-96"
                  y="-19"
                  width="192"
                  height="38"
                  rx="10"
                  className={`dep-node-rect ${cls} ${isSel ? 'is-selected' : ''}`}
                />
                <text x="0" y="4" textAnchor="middle" className="dep-node-label">
                  {n.label.length > 26 ? `${n.label.slice(0, 24)}…` : n.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {selectedNode && (
        <div className="dep-inspector">
          <div>
            <span className="card-tag" style={{ marginBottom: 4 }}>
              {selectedNode.node_type.replace('_', ' ').toUpperCase()}
            </span>
            <h4>{selectedNode.label}</h4>
            <p>{selectedNode.rationale}</p>
          </div>
          {selectedNode.source_quote && (
            <code>Triggered by verbatim quote: “{selectedNode.source_quote}”</code>
          )}
        </div>
      )}
    </div>
  )
}

export default function ContradictionsAndRadarView({ analysis, onUpdateAnalysis, onBack }) {
  const [resolutionNotes, setResolutionNotes] = useState({})
  const [filterStatus, setFilterStatus] = useState('all')

  if (!analysis) {
    return (
      <div className="glass-card empty-state">
        <h3>Run a Brief Analysis First</h3>
        <p>Contradictions and Hidden Dependencies are populated directly from verified input quotes.</p>
        <button type="button" className="btn btn-primary" onClick={onBack}>
          ← Open Studio
        </button>
      </div>
    )
  }

  const contradictions = analysis.contradictions || []
  const filteredContradictions =
    filterStatus === 'all' ? contradictions : contradictions.filter(c => c.status === filterStatus)

  function updateContradictionStatus(id, nextStatus) {
    const note = (resolutionNotes[id] || '').trim() || `Marked ${nextStatus} during team review.`
    const updated = {
      ...analysis,
      contradictions: contradictions.map(c =>
        c.id === id ? { ...c, status: nextStatus, resolution_note: note } : c,
      ),
      activity_timeline: [
        ...(analysis.activity_timeline || []),
        {
          timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
          action: `Conflict ${nextStatus}`,
          detail: `${id}: ${note}`,
        },
      ],
    }
    onUpdateAnalysis(recomputeDynamicReadiness(updated))
  }

  const openConflicts = contradictions.filter(c => c.status === 'open').length
  const radar = analysis.dependency_radar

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
          <span className="card-tag">CONTRADICTION &amp; HIDDEN DEPENDENCY RADAR</span>
          <h2>Cross-Clause Conflicts &amp; Implicit Architecture</h2>
          <p>
            Automatically flags contradictory requirements side-by-side and uncovers hidden
            technical infrastructure implied by requested features before coding starts.
          </p>
        </div>
        <div className="subview-stats-pills">
          <div className="stat-mini">
            <small>OPEN CONFLICTS</small>
            <strong style={{ color: openConflicts > 0 ? 'var(--crimson)' : 'var(--positive)' }}>
              {openConflicts}
            </strong>
          </div>
          <div className="stat-mini">
            <small>MANDATORY DEPS</small>
            <strong style={{ color: 'var(--sky)' }}>{radar?.total_mandatory ?? 0}</strong>
          </div>
          <div className="stat-mini">
            <small>LIVE READINESS</small>
            <strong>{analysis.readiness_report?.overall_score ?? analysis.clarity_score}%</strong>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← Studio
          </button>
        </div>
      </div>

      {/* SECTION 1: CONTRADICTION DETECTION ENGINE */}
      <section className="glass-card">
        <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="card-tag" style={{ marginBottom: 4 }}>
              CAPABILITY #2 · CROSS-CLAUSE CONTRADICTION ENGINE
            </span>
            <h3>Detected Contradictions &amp; Resolution History ({contradictions.length})</h3>
          </div>
          <div className="filter-pills">
            {['all', 'open', 'resolved', 'dismissed'].map(st => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${filterStatus === st ? 'active' : ''}`}
                onClick={() => setFilterStatus(st)}
              >
                {st.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {filteredContradictions.length === 0 ? (
          <div className="clean-banner">
            ✓ Zero contradictions in this view — conflicting statements are only flagged when directly supported by competing client quotes.
          </div>
        ) : (
          <div className="contradictions-grid">
            {filteredContradictions.map(c => (
              <article key={c.id} className={`contradiction-card status-${c.status}`}>
                <div className="point-top">
                  <span className={`status-badge ${c.status === 'open' ? 'missing' : c.status === 'resolved' ? 'confirmed' : 'unclear'}`}>
                    {c.severity.toUpperCase()} SEVERITY · {c.status.toUpperCase()}
                  </span>
                  <span className="axis-chip">{c.id}</span>
                </div>
                <h4>{c.title}</h4>
                <p>{c.explanation}</p>

                <div className="quotes-vs-grid">
                  <div className="quote-vs-box">
                    <small>CLAUSE A {c.span_a}</small>
                    <code>“{c.quote_a}”</code>
                  </div>
                  <div className="quote-vs-vs">VS</div>
                  <div className="quote-vs-box">
                    <small>CLAUSE B {c.span_b}</small>
                    <code>“{c.quote_b}”</code>
                  </div>
                </div>

                <div className="contra-question">
                  <strong>Clarification Prompt:</strong> {c.clarification_question}
                </div>

                {c.resolution_note && (
                  <div className="contra-history-note">
                    Resolution Record: {c.resolution_note}
                  </div>
                )}

                <div className="contra-actions-row">
                  <input
                    type="text"
                    value={resolutionNotes[c.id] || ''}
                    onChange={e => setResolutionNotes(prev => ({ ...prev, [c.id]: e.target.value }))}
                    placeholder="Add decision note before resolving..."
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => updateContradictionStatus(c.id, 'resolved')}
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => updateContradictionStatus(c.id, 'dismissed')}
                  >
                    Dismiss
                  </button>
                  {c.status !== 'open' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => updateContradictionStatus(c.id, 'open')}
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 2: HIDDEN TECHNICAL DEPENDENCY RADAR */}
      <section className="glass-card">
        <div className="pane-header">
          <div>
            <span className="card-tag gold-tag" style={{ marginBottom: 4 }}>
              CAPABILITY #3 · HIDDEN TECHNICAL DEPENDENCY RADAR
            </span>
            <h3>Interactive Dependency Graph &amp; Missing Architectural Decisions</h3>
          </div>
        </div>

        <InteractiveDependencyGraph radar={radar} />

        {(radar?.items || []).length > 0 && (
          <div className="dep-cards-grid">
            {radar.items.map(item => (
              <div key={item.id} className="dep-detail-card">
                <div className="point-top">
                  <span className="status-badge confirmed">FEATURE SIGNAL</span>
                  <code>“{item.source_quote}”</code>
                </div>
                <h4>{item.feature}</h4>
                <div className="dep-lists">
                  <div>
                    <small className="mand-label">Mandatory Infrastructure</small>
                    <ul>
                      {item.mandatory_dependencies.map((d, idx) => <li key={idx}>{d}</li>)}
                    </ul>
                  </div>
                  <div>
                    <small className="opt-label">Optional Recommendations</small>
                    <ul>
                      {item.optional_recommendations.map((d, idx) => <li key={idx}>{d}</li>)}
                    </ul>
                  </div>
                </div>
                <div className="dep-missing-q">
                  <strong>Missing Client Decision:</strong> {item.missing_decisions.join('; ')}
                  <br />
                  <strong>Targeted Question:</strong> {item.targeted_question}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </motion.div>
  )
}
