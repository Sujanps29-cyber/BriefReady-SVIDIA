import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import VerifierCoreScene from './VerifierCoreScene'

const STAGE_DETAILS = {
  inputs: {
    tag: 'STAGE 01 · SIGNAL INGESTION',
    title: 'Raw Unstructured Request & PII Guard',
    desc: 'Accepts arbitrary WhatsApp, Slack, or email text with zero CRM integrations. Optional local scrubber masks emails/phones before extraction while preserving original structure.',
    metrics: ['Zero auth barrier', 'Optional PII mask', 'Untrusted-text boundary'],
  },
  indexer: {
    tag: 'STAGE 02 · PASS-1 PARSER',
    title: 'Clause Offset Indexer & 160+ Term Lexicon',
    desc: 'Maps exact [start:end] character offsets across sentences, scans for 160+ vague modifiers ("modern", "quickly", "ASAP"), and extracts candidate deliverables, dates, budgets, and owners.',
    metrics: ['Exact [start:end] offsets', '6-axis taxonomy scan', '< 10 ms deterministic pass'],
  },
  verifier: {
    tag: 'STAGE 03 · PASS-2 CORE GUARDRAIL',
    title: 'Deterministic Substring Verification Gate',
    desc: 'Every Confirmed or Unclear claim must verify verbatim (or case/whitespace-normalized) inside the raw request. Any unanchored AI invention is rejected or downgraded to [To be confirmed].',
    metrics: ['0% silent assumptions', 'Verbatim quote enforcement', 'Offline fallback ready'],
  },
  brief: {
    tag: 'STAGE 04 · SAFE OUTPUT',
    title: 'Confirmed-Only Brief & Editable Checklist',
    desc: 'Builds the structured brief and deliverables checklist strictly from verified spans. Missing axes remain visibly locked as [To be confirmed] until the user edits them manually.',
    metrics: ['Inline brief editing', 'Checklist add/toggle/delete', 'Markdown & JSON export'],
  },
  questions: {
    tag: 'STAGE 05 · CLIENT HANDSHAKE',
    title: '6-Axis Clarity Meter & Prioritized Questions',
    desc: 'Scores scope readiness from 0–100% across all 6 axes and ranks 4–6 non-confrontational client questions (P0 Blocker, P1 Scope, P2 Polish) ready for 1-click copy.',
    metrics: ['P0 / P1 / P2 priority rank', 'WhatsApp & Email presets', '1-click clipboard copy'],
  },
}

export default function ArchitectureLabView({ analysis, lexiconCount, onBackStudio }) {
  const sceneRef = useRef(null)
  const [selectedStage, setSelectedStage] = useState('verifier')
  const info = STAGE_DETAILS[selectedStage] || STAGE_DETAILS.verifier

  return (
    <motion.div
      className="lab-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="section-head-row">
        <div>
          <span className="eyebrow">INTERACTIVE WEBGL ARCHITECTURE · THREE.JS</span>
          <h2>3D Two-Pass Verifier Engine Lab</h2>
          <p className="muted-sub">
            Orbit, zoom, and click any 3D stage to inspect how BriefReady guarantees zero-hallucination
            quote grounding.
          </p>
        </div>
        <div className="lab-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => sceneRef.current?.resetCamera()}
          >
            Reset Camera
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onBackStudio}>
            Back to Brief Studio →
          </button>
        </div>
      </div>

      <div className="lab-grid">
        <div className="lab-canvas-card">
          <VerifierCoreScene
            ref={sceneRef}
            selectedStage={selectedStage}
            onSelectStage={setSelectedStage}
            analysis={analysis}
          />
          <div className="lab-stage-pills">
            {Object.keys(STAGE_DETAILS).map(key => (
              <button
                key={key}
                type="button"
                className={`stage-pill ${selectedStage === key ? 'active' : ''}`}
                onClick={() => setSelectedStage(key)}
              >
                {key.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <aside className="lab-inspector-card">
          <span className="card-tag gold-tag">{info.tag}</span>
          <h3>{info.title}</h3>
          <p>{info.desc}</p>

          <div className="lab-metric-list">
            {info.metrics.map(m => (
              <div key={m} className="lab-metric-chip">
                <span>✦</span>
                <span>{m}</span>
              </div>
            ))}
          </div>

          <div className="lab-live-telemetry">
            <span className="eyebrow">LIVE BRIEF TELEMETRY</span>
            <div className="telemetry-grid">
              <div>
                <small>Clarity Score</small>
                <strong>{analysis ? `${analysis.clarity_score}%` : '—'}</strong>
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
                <small>Engine Mode</small>
                <strong style={{ fontSize: 11 }}>
                  {analysis?.engine_mode?.includes('Gemini') ? 'Hybrid LLM+Gate' : 'Deterministic Gate'}
                </strong>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </motion.div>
  )
}
