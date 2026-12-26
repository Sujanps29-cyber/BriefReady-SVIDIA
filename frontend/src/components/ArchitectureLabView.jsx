import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import VerifierCoreScene from './VerifierCoreScene'

const STAGE_DETAILS = {
  inputs: {
    order: '01',
    tag: 'STAGE 01 · SIGNAL INGESTION',
    title: 'Raw Unstructured Request, Regional Text & PII Guard',
    desc: 'Accepts informal WhatsApp, email, Slack, or webhook messages in English plus 5 Indian code-mixed languages (Hinglish, Kannada-English, Tamil-English, Telugu-English, Marathi-English). Optional PII scrubber masks emails and phones prior to analysis.',
    guarantee: 'Preserves exact original client wording',
    metrics: ['Zero login barrier', 'Optional PII redaction', '5 code-mixed language packs'],
  },
  indexer: {
    order: '02',
    tag: 'STAGE 02 · PASS-1 PARSER',
    title: 'Clause Offset Indexer & 168-Term Ambiguity Lexicon',
    desc: 'Computes exact [start:end] character offsets across every clause, runs 168 vague-term rules ("modern", "quickly", "ASAP"), detects regional expressions without rewriting evidence, and scores the brief against 9 domain-adaptive rubrics.',
    guarantee: 'Exact [start:end] span indexing',
    metrics: ['< 10 ms deterministic pass', '168 lexicon rules', '9 domain rubrics'],
  },
  verifier: {
    order: '03',
    tag: 'STAGE 03 · PASS-2 CORE GUARDRAIL',
    title: 'Deterministic Substring Verification Gate',
    desc: 'Every Confirmed or Unclear claim must verify verbatim (or case/whitespace-normalized) inside the source client request. Any unanchored AI claim or guess is strictly blocked (red branch) and locked as [To be confirmed].',
    guarantee: '0% silent assumptions or hallucinations',
    metrics: ['0% silent assumptions', 'Verbatim quote enforcement', 'Offline fallback ready'],
  },
  brief: {
    order: '04',
    tag: 'STAGE 04 · SAFE OUTPUT & HANDOVER',
    title: 'Confirmed-Only Brief, DoD Criteria & Sprint Sync',
    desc: 'Generates the editable brief, deliverables checklist, Pending acceptance criteria, Feature Traceability Matrix (REQ-01+), Developer Handover (MD/JSON/PDF), and Jira/Linear/Notion export bundles strictly from verified spans.',
    guarantee: 'Traceable REQ-01.. provenance',
    metrics: ['Inline brief editing', 'Pending DoD criteria', 'Jira / Linear / Notion sync'],
  },
  questions: {
    order: '05',
    tag: 'STAGE 05 · CLIENT HANDSHAKE',
    title: 'Prioritized Questions & Shareable Sign-Off Link',
    desc: 'Scores scope readiness dynamically across 9 factors, ranks P0/P1/P2 clarification questions, and generates token-protected shareable client links so clients can reply and sign off directly through the same Verifier Gate.',
    guarantee: 'Token-verified client audit trail',
    metrics: ['P0 / P1 / P2 priority rank', 'Shareable sign-off links', 'Multi-turn reply merge'],
  },
}

export default function ArchitectureLabView({ analysis, lexiconCount, onBackStudio }) {
  const sceneRef = useRef(null)
  const [selectedStage, setSelectedStage] = useState('verifier')
  const [sceneMode, setSceneMode] = useState('pipeline') // 'pipeline' | 'constellation'
  const [selectedDepNode, setSelectedDepNode] = useState(null)
  const info = STAGE_DETAILS[selectedStage] || STAGE_DETAILS.verifier
  const auditRows = (analysis?.verifier_audit || []).slice(0, 6)

  return (
    <motion.div
      className="lab-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      <div className="section-head-row glass-header-strip">
        <div>
          <span className="eyebrow">INTERACTIVE WEBGL ARCHITECTURE · THREE.JS</span>
          <h2>
            {sceneMode === 'pipeline'
              ? '3D Two-Pass Verifier Engine Lab'
              : '3D Feature-Dependency Constellation'}
          </h2>
          <p className="muted-sub">
            Drag to orbit, scroll to zoom, and click any 3D node to inspect how BriefReady guarantees zero-hallucination quote verification from raw chat to sprint handover.
          </p>
        </div>
        <div className="lab-actions">
          <button
            type="button"
            className={`btn btn-sm ${sceneMode === 'pipeline' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSceneMode('pipeline')}
          >
            Pipeline Mode
          </button>
          <button
            type="button"
            className={`btn btn-sm ${sceneMode === 'constellation' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSceneMode('constellation')}
          >
            3D Dependency Orbit ({analysis?.dependency_radar?.items?.length ?? 0})
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => sceneRef.current?.resetCamera()}
          >
            Reset View
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackStudio}>
            ← Back to Studio
          </button>
        </div>
      </div>

      {/* FULL-WIDTH WIDE & CRYSTAL-CLEAR 3D VIEWPORT */}
      <div className="lab-canvas-wide">
        <VerifierCoreScene
          ref={sceneRef}
          selectedStage={selectedStage}
          onSelectStage={setSelectedStage}
          analysis={analysis}
          sceneMode={sceneMode}
          selectedDepNode={selectedDepNode}
          onSelectDepNode={setSelectedDepNode}
        />
        {sceneMode === 'pipeline' && (
          <div className="lab-stage-pills">
            {Object.keys(STAGE_DETAILS).map(key => (
              <button
                key={key}
                type="button"
                className={`stage-pill ${selectedStage === key ? 'active' : ''}`}
                onClick={() => setSelectedStage(key)}
              >
                {STAGE_DETAILS[key].order} · {key.toUpperCase()}
              </button>
            ))}
          </div>
        )}
        <div className="lab-canvas-hint">Drag to rotate · Scroll to zoom · Click nodes</div>
      </div>

      {/* BELOW 3D: WIDE DETERMINISTIC VERIFICATION GATE INSPECTOR & TABLE */}
      <section className="glass-card lab-below-panel">
        {sceneMode === 'constellation' ? (
          <div className="lab-inspector-wide-head">
            <div>
              <span className="card-tag gold-tag">
                {selectedDepNode ? selectedDepNode.kind.toUpperCase() : '3D DEPENDENCY CONSTELLATION'}
              </span>
              <h3>{selectedDepNode ? selectedDepNode.label : 'Click Any Orbital Feature or Dependency Node'}</h3>
              <p>
                {selectedDepNode
                  ? selectedDepNode.detail
                  : 'Center gold core represents the active Domain Rubric. Blue spheres are verified features requested by the client; crimson octahedrons are mandatory infrastructure dependencies hidden inside those features.'}
              </p>
              {selectedDepNode?.quote && (
                <div className="quote-cite-bar" style={{ marginTop: 8 }}>
                  <span>Source Quote: “{selectedDepNode.quote}”</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="lab-inspector-wide-head">
              <div>
                <span className="card-tag gold-tag">{info.tag}</span>
                <h3>{info.title}</h3>
                <p>{info.desc}</p>
              </div>
              <div className="lab-telemetry-inline">
                <div>
                  <small>Readiness</small>
                  <strong>{analysis ? `${analysis.readiness_report?.overall_score ?? analysis.clarity_score}%` : '—'}</strong>
                </div>
                <div>
                  <small>Verified Spans</small>
                  <strong>{analysis ? analysis.quote_spans.length : '—'}</strong>
                </div>
                <div>
                  <small>Lexicon Rules</small>
                  <strong>{lexiconCount}+</strong>
                </div>
                <div>
                  <small>Hidden Deps</small>
                  <strong>{analysis?.dependency_radar?.total_mandatory ?? 0}</strong>
                </div>
                <div>
                  <small>Domain Rubric</small>
                  <strong style={{ fontSize: 12 }}>{analysis?.domain_assessment?.domain_label || 'Auto'}</strong>
                </div>
              </div>
            </div>

            <div className="lab-metric-strip">
              {info.metrics.map(m => (
                <div key={m} className="lab-metric-chip">
                  <span>✦</span>
                  <span>{m}</span>
                </div>
              ))}
            </div>

            {/* FULL-WIDTH 5-STAGE ARCHITECTURE TABLE */}
            <div className="trace-table-scroll" style={{ marginTop: 14 }}>
              <table className="trace-table">
                <thead>
                  <tr>
                    <th style={{ width: '9%' }}>Stage</th>
                    <th style={{ width: '26%' }}>Component</th>
                    <th style={{ width: '40%' }}>Core Responsibility</th>
                    <th style={{ width: '25%' }}>Zero-Drift Guarantee</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(STAGE_DETAILS).map(([key, st]) => (
                    <tr
                      key={key}
                      onClick={() => setSelectedStage(key)}
                      className={selectedStage === key ? 'lab-table-row-active' : ''}
                      style={{ cursor: 'pointer' }}
                    >
                      <td><code>{st.order}</code></td>
                      <td><strong>{st.title}</strong></td>
                      <td style={{ color: 'var(--text-secondary)' }}>{st.desc}</td>
                      <td><span className="status-badge confirmed">{st.guarantee}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {auditRows.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <span className="card-tag">LIVE PASS-2 VERIFIER AUDIT SAMPLE (CURRENT BRIEF)</span>
                <div className="trace-table-scroll" style={{ marginTop: 8 }}>
                  <table className="trace-table">
                    <thead>
                      <tr>
                        <th>Claim / Signal</th>
                        <th>Verbatim Quote</th>
                        <th>Span</th>
                        <th>Gate Outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditRows.map((row, idx) => (
                        <tr key={idx}>
                          <td><strong>{row.claim}</strong></td>
                          <td>{row.quote ? <code>“{row.quote}”</code> : <span className="muted-dash">—</span>}</td>
                          <td><code>{row.span}</code></td>
                          <td><span className={`outcome-pill ${row.outcome}`}>{row.outcome}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </motion.div>
  )
}
