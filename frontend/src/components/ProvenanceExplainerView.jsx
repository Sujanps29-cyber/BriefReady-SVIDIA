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

  return (
    <motion.div
      className="xai-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="section-head-row">
        <div>
          <span className="eyebrow">EXPLAINABLE BRIEF SCORING &amp; PROVENANCE LEDGER</span>
          <h2>6-Axis Clarity Waterfall &amp; Verifier Audit</h2>
          <p className="muted-sub">
            Transparent attribution showing how each requirement dimension contributes to the{' '}
            <strong>{analysis.clarity_score}%</strong> Scope Clarity Score.
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onBackStudio}>
          Back to Brief Studio →
        </button>
      </div>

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
