import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'

function AxisWaterfallSvg({ axes, totalScore, selectedIdx, onSelectIdx }) {
  const steps = useMemo(() => {
    const pts = [{ label: 'Baseline 0%', value: 0, delta: 0, idx: -1 }]
    let acc = 0
    axes.forEach((ax, idx) => {
      acc += ax.score
      pts.push({
        label: ax.label.split(' ')[0],
        value: acc,
        delta: ax.score,
        max: ax.max_score,
        status: ax.status,
        idx,
      })
    })
    return pts
  }, [axes])

  const w = 760
  const h = 230
  const padL = 52
  const padR = 28
  const padT = 24
  const padB = 36

  const xPos = i => padL + (i / Math.max(1, steps.length - 1)) * (w - padL - padR)
  const yPos = v => padT + (1 - Math.min(100, Math.max(0, v)) / 100) * (h - padT - padB)

  return (
    <div className="shap-svg-container">
      <svg viewBox={`0 0 ${w} ${h}`} className="shap-path-svg" role="img" aria-label="6-Axis Clarity Waterfall">
        {[0, 25, 50, 75, 100].map(tick => (
          <g key={tick}>
            <line
              x1={padL}
              x2={w - padR}
              y1={yPos(tick)}
              y2={yPos(tick)}
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 4"
            />
            <text x={8} y={yPos(tick) + 4} fill="#777786" fontSize="10" fontFamily="JetBrains Mono">
              {tick}%
            </text>
          </g>
        ))}

        {steps.map((pt, i) => {
          if (i === 0) return null
          const prev = steps[i - 1]
          const color =
            pt.status === 'confirmed' ? '#10b981' : pt.status === 'unclear' ? '#d4a853' : '#f87171'
          return (
            <line
              key={`seg-${i}`}
              x1={xPos(i - 1)}
              y1={yPos(prev.value)}
              x2={xPos(i)}
              y2={yPos(pt.value)}
              stroke={color}
              strokeWidth="2.8"
            />
          )
        })}

        {steps.map((pt, i) => {
          const cx = xPos(i)
          const cy = yPos(pt.value)
          const isSel = selectedIdx === pt.idx
          const fill =
            i === 0
              ? '#94a3b8'
              : pt.status === 'confirmed'
                ? '#10b981'
                : pt.status === 'unclear'
                  ? '#d4a853'
                  : '#f87171'
          return (
            <g key={`nd-${i}`} style={{ cursor: pt.idx >= 0 ? 'pointer' : 'default' }} onClick={() => pt.idx >= 0 && onSelectIdx(pt.idx)}>
              <circle cx={cx} cy={cy} r={isSel ? 7.5 : 5.5} fill={fill} stroke="#070709" strokeWidth="2" />
              <text x={cx} y={h - 10} textAnchor="middle" fill="#a1a1aa" fontSize="10" fontFamily="Inter">
                {pt.label}
              </text>
              {i > 0 && (
                <text x={cx} y={cy - 11} textAnchor="middle" fill={fill} fontSize="10" fontFamily="JetBrains Mono">
                  +{pt.delta}
                </text>
              )}
            </g>
          )
        })}

        <text x={w - padR} y={16} textAnchor="end" fill="#d4a853" fontSize="11" fontFamily="JetBrains Mono">
          Total Readiness: {totalScore}%
        </text>
      </svg>
    </div>
  )
}

export default function ProvenanceExplainerView({ analysis, onBackStudio }) {
  const [selectedAxisIdx, setSelectedAxisIdx] = useState(0)

  if (!analysis) {
    return (
      <div className="glass-card" style={{ padding: 28 }}>
        <h3>No Brief Analyzed Yet</h3>
        <p className="muted-sub">Run any project request in BriefReady Studio to view its 6-Axis Clarity Waterfall and Verifier Provenance Ledger.</p>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBackStudio}>
          Go to Brief Studio →
        </button>
      </div>
    )
  }

  const axes = analysis.axis_breakdown || []
  const confirmedWeight = axes.reduce((s, a) => s + a.score, 0)
  const gapWeight = Math.max(0, 100 - confirmedWeight)
  const activeAxis = axes[selectedAxisIdx] || axes[0]
  const readiness = analysis.readiness_report

  return (
    <motion.div
      className="xai-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="section-head-row">
        <div>
          <span className="eyebrow">SMART PROJECT READINESS REPORT &amp; CLARITY WATERFALL</span>
          <h2>9-Factor Project Readiness &amp; Verifier Audit</h2>
          <p className="muted-sub">
            Transparent score decomposition combining the 6 requirement axes with live contradictions,
            hidden dependencies, open blockers, and domain checklists.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBackStudio}>
          Back to Brief Studio →
        </button>
      </div>

      {readiness && (
        <div className="glass-card readiness-hero-card" style={{ padding: 20, marginBottom: 16 }}>
          <div className="pane-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <span className="card-tag gold-tag">CAPABILITY #9 · SMART PROJECT READINESS ENGINE</span>
              <h3>{readiness.readiness_label}</h3>
              <p className="muted-sub" style={{ margin: '4px 0 0' }}>{readiness.score_explanation}</p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className="axis-chip">{analysis.domain_assessment?.domain_label || 'General'}</span>
              <span className={`clarity-pill ${readiness.overall_score >= 75 ? 'high' : readiness.overall_score >= 45 ? 'mid' : 'low'}`}>
                {readiness.overall_score}% READY
              </span>
            </div>
          </div>

          <div className="readiness-penalties-grid">
            <div className="r-stat">
              <small>6-Axis Base Score</small>
              <strong>{analysis.clarity_score}%</strong>
            </div>
            <div className="r-stat">
              <small>Contradiction Penalty</small>
              <strong style={{ color: readiness.contradiction_penalty > 0 ? 'var(--crimson)' : 'var(--positive)' }}>
                -{readiness.contradiction_penalty}%
              </strong>
            </div>
            <div className="r-stat">
              <small>Hidden Dependency Penalty</small>
              <strong style={{ color: readiness.dependency_gap_penalty > 0 ? 'var(--amber)' : 'var(--positive)' }}>
                -{readiness.dependency_gap_penalty}%
              </strong>
            </div>
            <div className="r-stat">
              <small>Open Client Questions</small>
              <strong>{readiness.unresolved_questions_count}</strong>
            </div>
            <div className="r-stat">
              <small>Heuristic Technical Risks</small>
              <strong>{readiness.technical_risks_count}</strong>
            </div>
          </div>

          <div className="handover-grid-2" style={{ marginTop: 14 }}>
            <div className="handover-block">
              <h4>Major Execution Blockers ({readiness.major_blockers.length})</h4>
              <ul className="handover-ul">
                {readiness.major_blockers.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </div>
            <div className="handover-block">
              <h4>Recommended Next Steps</h4>
              <ul className="handover-ul">
                {readiness.recommended_next_steps.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="xai-top-grid">
        <div className="glass-card" style={{ padding: 20 }}>
          <span className="card-tag gold-tag">AXIS SCORE WATERFALL</span>
          <AxisWaterfallSvg
            axes={axes}
            totalScore={analysis.clarity_score}
            selectedIdx={selectedAxisIdx}
            onSelectIdx={setSelectedAxisIdx}
          />
          {activeAxis && (
            <div className="axis-detail-strip">
              <strong>{activeAxis.label}:</strong> {activeAxis.score} / {activeAxis.max_score} pts —{' '}
              <span>{activeAxis.reason}</span>
            </div>
          )}
        </div>

        <div className="glass-card" style={{ padding: 20 }}>
          <span className="card-tag emerald-tag">FORCE TUG-OF-WAR</span>
          <h3>Confirmed Proof vs. Unsettled Gaps</h3>
          <div className="tug-bar">
            <div className="tug-confirmed" style={{ width: `${confirmedWeight}%` }}>
              {confirmedWeight > 12 ? `${Math.round(confirmedWeight)}% Verified` : ''}
            </div>
            <div className="tug-gap" style={{ width: `${gapWeight}%` }}>
              {gapWeight > 12 ? `${Math.round(gapWeight)}% Unclear/Missing` : ''}
            </div>
          </div>

          <div className="axis-bars-list">
            {axes.map((ax, idx) => (
              <button
                key={ax.axis}
                type="button"
                className={`axis-bar-row ${selectedAxisIdx === idx ? 'selected' : ''}`}
                onClick={() => setSelectedAxisIdx(idx)}
              >
                <div className="axis-bar-meta">
                  <span>{ax.label}</span>
                  <code>
                    {ax.score}/{ax.max_score}
                  </code>
                </div>
                <div className="axis-mini-track">
                  <div
                    className={`axis-mini-fill ${ax.status}`}
                    style={{ width: `${(ax.score / ax.max_score) * 100}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="glass-card" style={{ padding: 20, marginTop: 16 }}>
        <span className="card-tag">SUBSTRING VERIFIER AUDIT LOG</span>
        <h3>Zero-Hallucination Grounding Provenance</h3>
        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th>Claim / Finding</th>
                <th>Quoted Substring</th>
                <th>Span Offset</th>
                <th>Gate Outcome</th>
                <th>Verification Note</th>
              </tr>
            </thead>
            <tbody>
              {analysis.verifier_audit.map((row, idx) => (
                <tr key={idx}>
                  <td><strong>{row.claim}</strong></td>
                  <td>{row.quote ? <code>“{row.quote}”</code> : <span className="muted-dash">—</span>}</td>
                  <td><code>{row.span}</code></td>
                  <td>
                    <span className={`outcome-pill ${row.outcome}`}>{row.outcome}</span>
                  </td>
                  <td>{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  )
}
