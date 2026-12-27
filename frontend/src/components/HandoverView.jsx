import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { API_BASE } from '../data/samplesAndLexicon'

function buildLocalHandoverMarkdown(analysis) {
  const b = analysis.draft_brief || {}
  const confirmed = (analysis.triaged_points || []).filter(p => p.status === 'confirmed')
  const openQs = (analysis.client_questions || []).filter(q => q.status !== 'answered')
  const criteria = analysis.acceptance_criteria || []
  const risks = analysis.risk_predictions || []
  const radarItems = analysis.dependency_radar?.items || []
  const trace = analysis.traceability_matrix || []

  return [
    '# BriefReady — Developer Project Handover Specification',
    `**Project Domain:** ${analysis.domain_assessment?.domain_label || 'General Software'}`,
    `**Scope Clarity Score:** ${analysis.clarity_score}% | **Readiness:** ${analysis.readiness_report?.overall_score ?? analysis.clarity_score}%`,
    '',
    '## 1. Project Overview & Source Provenance',
    `- **Summary:** ${b.project_summary}`,
    `- **Original Request (Quoted):** \`"${analysis.original_request}"\``,
    '',
    '## 2. Confirmed Objectives & Functional Requirements',
    ...(confirmed.length
      ? confirmed.map(p => `- **${p.title}** (\`${p.axis}\`) — Evidence: \`"${p.quote}"\` [${p.span_start}:${p.span_end}]`)
      : ['- To be confirmed']),
    '',
    '## 3. Technical & Timeline Constraints',
    `- **Budget & Tech Stack:** ${b.constraints_and_budget}`,
    `- **Timeline:** ${b.timeline}`,
    `- **Content & Ownership:** ${b.content_and_ownership}`,
    '',
    '## 4. Hidden Technical Dependencies',
    ...(radarItems.length
      ? radarItems.map(d => `- **${d.feature}** ("${d.source_quote}"): Mandatory -> ${d.mandatory_dependencies.join(', ')}`)
      : ['- None flagged']),
    '',
    '## 5. Acceptance Criteria & Definition of Done',
    `- **Definition of Done Target:** ${b.definition_of_done}`,
    ...criteria.map(ac => `- [${ac.status}] **${ac.requirement_title}:** ${ac.criterion}`),
    '',
    '## 6. Heuristic Risk Register',
    ...(risks.length
      ? risks.map(r => `- **[${r.severity.toUpperCase()}] ${r.category}:** ${r.supporting_evidence} -> Mitigation: ${r.recommended_mitigation}`)
      : ['- None flagged']),
    '',
    '## 7. Open Client Questions',
    ...(openQs.length
      ? openQs.map((q, i) => `${i + 1}. **[${q.priority}]** ${q.question}`)
      : ['- All questions resolved']),
    '',
    '## 8. Feature Traceability Provenance',
    ...trace.map(t => `- **${t.requirement_id}** [${t.verification_status.toUpperCase()}]: ${t.extracted_requirement} ${t.original_quote ? `— Cite: "${t.original_quote}" [${t.span_start}:${t.span_end}]` : ''}`),
  ].join('\n')
}

export default function HandoverView({ analysis, onBack }) {
  const [banner, setBanner] = useState('')
  const [serverMarkdown, setServerMarkdown] = useState('')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    setServerMarkdown('')
  }, [analysis?.analysis_id])

  const markdownPreview = useMemo(() => {
    if (!analysis) return ''
    return serverMarkdown || buildLocalHandoverMarkdown(analysis)
  }, [analysis, serverMarkdown])

  if (!analysis) {
    return (
      <div className="glass-card empty-state">
        <h3>Run Analysis to Generate Developer Handover</h3>
        <p>The handover module compiles verified briefs, dependencies, acceptance criteria, risks, and traceability provenance.</p>
        <button type="button" className="btn btn-primary" onClick={onBack}>
          ← Open Studio
        </button>
      </div>
    )
  }

  async function handleGenerateFromServer() {
    setExporting(true)
    try {
      const resp = await fetch(`${API_BASE}/api/export/handover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          original_request: analysis.original_request,
          clarity_score: analysis.clarity_score,
          draft_brief: analysis.draft_brief,
          triaged_points: analysis.triaged_points,
          deliverables_checklist: analysis.deliverables_checklist,
          client_questions: analysis.client_questions,
          domain_assessment: analysis.domain_assessment,
          contradictions: analysis.contradictions,
          dependency_radar: analysis.dependency_radar,
          acceptance_criteria: analysis.acceptance_criteria,
          risk_predictions: analysis.risk_predictions,
          traceability_matrix: analysis.traceability_matrix,
          complexity_report: analysis.complexity_report,
        }),
      })
      if (resp.ok) {
        const data = await resp.json()
        setServerMarkdown(data.markdown)
        setBanner('Synced Handover Spec with FastAPI Backend')
      }
    } catch {
      setBanner('Using local verified handover bundle')
    } finally {
      setExporting(false)
      window.setTimeout(() => setBanner(''), 2500)
    }
  }

  function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    setBanner(`Downloaded ${filename}`)
    window.setTimeout(() => setBanner(''), 2400)
  }

  function handlePrintPdf() {
    setBanner('Opening Print / Save as PDF Dialog')
    window.print()
  }

  const b = analysis.draft_brief || {}
  const confirmed = (analysis.triaged_points || []).filter(p => p.status === 'confirmed')
  const openQs = (analysis.client_questions || []).filter(q => q.status !== 'answered')
  const criteria = analysis.acceptance_criteria || []
  const risks = analysis.risk_predictions || []
  const deps = analysis.dependency_radar?.items || []

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.28 }}
      className="subview-stack handover-sheet"
    >
      <div className="glass-card subview-hero no-print">
        <div>
          <span className="card-tag">CAPABILITY #13 · SMART DEVELOPER HANDOVER GENERATOR</span>
          <h2>Production Handover Specification</h2>
          <p>
            Evidence-grounded engineering specification containing overview, confirmed functional requirements,
            dependencies, acceptance criteria, risks, open questions, and DoD — exportable as Markdown, JSON, or PDF.
          </p>
        </div>
        <div className="handover-export-btns">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleGenerateFromServer} disabled={exporting}>
            {exporting ? 'Syncing…' : 'Sync Spec'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => downloadFile(markdownPreview, `handover-${analysis.analysis_id}.md`, 'text/markdown')}
          >
            Export Markdown
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => downloadFile(JSON.stringify(analysis, null, 2), `handover-${analysis.analysis_id}.json`, 'application/json')}
          >
            Export JSON
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handlePrintPdf}>
            Export PDF / Print
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
            ← Studio
          </button>
        </div>
      </div>

      {banner && <div className="toast-pill no-print">✓ {banner}</div>}

      <div className="glass-card handover-preview-card">
        <div className="handover-doc-header">
          <div>
            <small>{analysis.domain_assessment?.domain_label || 'Software Specification'}</small>
            <h2>BriefReady — Developer Handover Brief</h2>
          </div>
          <div className="handover-badges">
            <span className="status-badge confirmed">Clarity {analysis.clarity_score}%</span>
            <span className="axis-chip">
              Readiness {analysis.readiness_report?.overall_score ?? analysis.clarity_score}%
            </span>
          </div>
        </div>

        <div className="handover-grid-2">
          <div className="handover-block">
            <h4>1. Project Overview &amp; Original Quote</h4>
            <p><strong>Summary:</strong> {b.project_summary}</p>
            <blockquote className="handover-quote">“{analysis.original_request}”</blockquote>
          </div>
          <div className="handover-block">
            <h4>2. Constraints, Timeline &amp; Ownership</h4>
            <ul className="handover-ul">
              <li><strong>Deliverables:</strong> {b.deliverables}</li>
              <li><strong>Timeline:</strong> {b.timeline}</li>
              <li><strong>Budget / Stack:</strong> {b.constraints_and_budget}</li>
              <li><strong>Ownership:</strong> {b.content_and_ownership}</li>
              <li><strong>Definition of Done:</strong> {b.definition_of_done}</li>
            </ul>
          </div>
        </div>

        <div className="handover-block">
          <h4>3. Verified Functional Requirements &amp; Source Provenance ({confirmed.length})</h4>
          <div className="handover-reqs-list">
            {confirmed.length ? confirmed.map(pt => (
              <div key={pt.id} className="handover-req-row">
                <strong>{pt.title}</strong>
                <span>Cite: “{pt.quote}” [{pt.span_start}:{pt.span_end}]</span>
              </div>
            )) : <p>No confirmed functional requirements locked yet — clarify open P0 questions first.</p>}
          </div>
        </div>

        <div className="handover-grid-2">
          <div className="handover-block">
            <h4>4. Technical Dependencies ({deps.length} Chains)</h4>
            {deps.length ? (
              <ul className="handover-ul">
                {deps.map(d => (
                  <li key={d.id}>
                    <strong>{d.feature}</strong> (“{d.source_quote}”): {d.mandatory_dependencies.join(', ')}
                  </li>
                ))}
              </ul>
            ) : <p>No complex implicit dependencies detected.</p>}
          </div>
          <div className="handover-block">
            <h4>5. Heuristic Project Risks ({risks.length})</h4>
            {risks.length ? (
              <ul className="handover-ul">
                {risks.map(r => (
                  <li key={r.id}>
                    <strong>[{r.severity.toUpperCase()}] {r.category}:</strong> {r.supporting_evidence}
                  </li>
                ))}
              </ul>
            ) : <p>Zero critical risks flagged.</p>}
          </div>
        </div>

        <div className="handover-grid-2">
          <div className="handover-block">
            <h4>6. Measurable Acceptance Criteria ({criteria.length})</h4>
            {criteria.length ? (
              <ul className="handover-ul">
                {criteria.map(ac => (
                  <li key={ac.id}>
                    <code>[{ac.status}]</code> {ac.criterion}
                  </li>
                ))}
              </ul>
            ) : <p>Add confirmed features to generate measurable test criteria.</p>}
          </div>
          <div className="handover-block">
            <h4>7. Open Client Questions ({openQs.length})</h4>
            {openQs.length ? (
              <ol className="handover-ol">
                {openQs.map(q => (
                  <li key={q.id}><strong>[{q.priority}]</strong> {q.question}</li>
                ))}
              </ol>
            ) : <p>All client questions answered!</p>}
          </div>
        </div>
      </div>
    </motion.div>
  )
}
