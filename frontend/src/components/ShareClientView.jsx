import { useEffect, useState } from 'react'
import { API_BASE } from '../data/samplesAndLexicon'
import WorkspaceBackdrop from './WorkspaceBackdrop'

export default function ShareClientView({ token, onExitToStudio }) {
  const [doc, setDoc] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [responderName, setResponderName] = useState('')
  const [generalReply, setGeneralReply] = useState('')
  const [questionAnswers, setQuestionAnswers] = useState({})
  const [conflictNotes, setConflictNotes] = useState({})
  const [approveSignOff, setApproveSignOff] = useState(false)
  const [signOffNote, setSignOffNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setToast('')
    fetch(`${API_BASE}/api/share/${encodeURIComponent(token)}`)
      .then(async res => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.detail || 'This clarification link was not found or has expired.')
        }
        return res.json()
      })
      .then(data => {
        if (!active) return
        setDoc(data)
        setResponderName(prev => prev || data.client_name || 'Client')
      })
      .catch(err => {
        if (active) setError(err.message || 'Unable to load shared brief.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!responderName.trim() || submitting) return
    const hasQuestionAnswer = Object.values(questionAnswers).some(v => String(v || '').trim().length > 0)
    const hasConflictNote = Object.values(conflictNotes).some(v => String(v || '').trim().length > 0)
    if (!generalReply.trim() && !hasQuestionAnswer && !hasConflictNote && !approveSignOff) {
      setError('Please answer at least one question, add a reply, resolve a conflict, or check the sign-off box before submitting.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch(`${API_BASE}/api/share/${encodeURIComponent(token)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          responder_name: responderName.trim(),
          answer_text: generalReply.trim(),
          question_answers: questionAnswers,
          contradiction_resolutions: conflictNotes,
          approve_sign_off: approveSignOff,
          sign_off_note: signOffNote.trim(),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.detail || 'Failed to submit response.')
      }
      const updated = await res.json()
      setDoc(updated)
      setGeneralReply('')
      setQuestionAnswers({})
      setConflictNotes({})
      setToast(
        approveSignOff
          ? 'Scope approved and signed off — audit trail saved!'
          : 'Clarifications verified through the Substring Gate and saved!',
      )
      window.setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setError(err.message || 'Network error while saving your reply.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="share-shell">
        <WorkspaceBackdrop stage={0} />
        <div className="glass-card share-center-card">
          <h3>Loading Client Clarification Portal…</h3>
          <p className="muted-sub">Verifying your unique project brief token.</p>
        </div>
      </div>
    )
  }

  if (error && !doc) {
    return (
      <div className="share-shell">
        <WorkspaceBackdrop stage={0} />
        <div className="glass-card share-center-card">
          <span className="card-tag">INVALID OR EXPIRED LINK</span>
          <h2>Clarification Link Unavailable</h2>
          <p className="muted-sub">{error}</p>
          <button type="button" className="btn btn-primary" onClick={onExitToStudio}>
            Open BriefReady Studio →
          </button>
        </div>
      </div>
    )
  }

  const analysis = doc.analysis || {}
  const openQuestions = (analysis.client_questions || []).filter(q => q.status !== 'answered')
  const openConflicts = (analysis.contradictions || []).filter(c => c.status === 'open')
  const confirmedPts = (analysis.triaged_points || []).filter(p => p.status === 'confirmed')

  return (
    <div className="share-shell">
      <WorkspaceBackdrop stage={1} />
      <div className="share-container">
        <header className="glass-card share-header">
          <div>
            <span className="card-tag gold-tag">BRIEFREADY · CLIENT CLARIFICATION &amp; SIGN-OFF PORTAL</span>
            <h1>{doc.project_title || 'Project Scope Review'}</h1>
            <p className="muted-sub">
              Shared with <strong>{doc.client_name}</strong> · No login required · Every reply is verified strictly against your exact wording.
            </p>
            {doc.builder_note && (
              <div className="share-builder-note">
                <strong>Note from team:</strong> {doc.builder_note}
              </div>
            )}
          </div>
          <div className="share-header-meta">
            <span className={`status-badge ${doc.status === 'signed_off' ? 'confirmed' : doc.status === 'client_replied' ? 'unclear' : 'missing'}`}>
              {doc.status === 'signed_off'
                ? '✓ SIGNED OFF'
                : doc.status === 'client_replied'
                  ? 'REPLIED'
                  : 'AWAITING CLARIFICATION'}
            </span>
            <div className="share-score-pill">
              <small>CLARITY</small>
              <strong>{analysis.clarity_score ?? 0}%</strong>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onExitToStudio}>
              Open Main App
            </button>
          </div>
        </header>

        {toast && <div className="toast-pill">✓ {toast}</div>}
        {error && <div className="share-error-bar">{error}</div>}

        {doc.sign_off && (
          <div className="glass-card share-signed-banner">
            <strong>✓ Signed Off by {doc.sign_off.approved_by}</strong>
            <span>{doc.sign_off.note}</span>
            <small>{doc.sign_off.approved_at_utc}</small>
          </div>
        )}

        <div className="share-grid">
          <section className="glass-card share-panel">
            <span className="card-tag">CURRENT VERIFIED BRIEF</span>
            <h3>What We Have Confirmed So Far ({confirmedPts.length})</h3>
            <blockquote className="handover-quote">“{analysis.original_request}”</blockquote>
            <div className="share-confirmed-list">
              {confirmedPts.length > 0 ? (
                confirmedPts.map(pt => (
                  <div key={pt.id} className="share-confirmed-item">
                    <strong>{pt.title}</strong>
                    {pt.quote && <code>“{pt.quote}”</code>}
                  </div>
                ))
              ) : (
                <p className="muted-sub">Nothing confirmed yet — please answer the questions to lock scope.</p>
              )}
            </div>

            <div className="share-brief-summary">
              <div><small>Deliverables</small><span>{analysis.draft_brief?.deliverables || 'To be confirmed'}</span></div>
              <div><small>Timeline</small><span>{analysis.draft_brief?.timeline || 'To be confirmed'}</span></div>
              <div><small>Budget / Stack</small><span>{analysis.draft_brief?.constraints_and_budget || 'To be confirmed'}</span></div>
              <div><small>Ownership</small><span>{analysis.draft_brief?.content_and_ownership || 'To be confirmed'}</span></div>
            </div>
          </section>

          <form className="glass-card share-panel" onSubmit={handleSubmit}>
            <span className="card-tag gold-tag">YOUR REPLY &amp; APPROVAL</span>
            <h3>Answer Open Questions ({openQuestions.length})</h3>

            <label className="share-field-label" htmlFor="share-name">Your Name</label>
            <input
              id="share-name"
              type="text"
              required
              value={responderName}
              onChange={e => setResponderName(e.target.value)}
              placeholder="Enter your full name"
              className="share-input"
            />

            {openQuestions.length > 0 && (
              <div className="share-questions-stack">
                {openQuestions.map(q => (
                  <div key={q.id} className="share-q-card">
                    <div className="q-top">
                      <span className={`prio-badge ${q.priority}`}>{q.priority}</span>
                      <span className="axis-chip">{q.topic_group || q.axis}</span>
                    </div>
                    <p>{q.question}</p>
                    <input
                      type="text"
                      value={questionAnswers[q.id] || ''}
                      onChange={e =>
                        setQuestionAnswers(prev => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Type your confirmed answer here..."
                      className="share-input"
                    />
                  </div>
                ))}
              </div>
            )}

            {openConflicts.length > 0 && (
              <div className="share-questions-stack">
                <h4>Resolve Flagged Conflicts ({openConflicts.length})</h4>
                {openConflicts.map(c => (
                  <div key={c.id} className="share-q-card conflict">
                    <strong>{c.title}</strong>
                    <small>“{c.quote_a}” vs “{c.quote_b}”</small>
                    <input
                      type="text"
                      value={conflictNotes[c.id] || ''}
                      onChange={e =>
                        setConflictNotes(prev => ({ ...prev, [c.id]: e.target.value }))
                      }
                      placeholder="Which requirement should we prioritize?"
                      className="share-input"
                    />
                  </div>
                ))}
              </div>
            )}

            <label className="share-field-label" htmlFor="share-general">
              Additional Message / Reply (optional — English, Hinglish, Kannada, Tamil, Telugu, Marathi)
            </label>
            <textarea
              id="share-general"
              rows={3}
              value={generalReply}
              onChange={e => setGeneralReply(e.target.value)}
              placeholder='e.g., "We need Home, About, Contact pages with Stripe payments by 28th Jan 2027. Budget is ₹75,000, our team provides photos, deploy on Vercel."'
              className="share-input"
            />

            <label className="share-signoff-toggle">
              <input
                type="checkbox"
                checked={approveSignOff}
                onChange={e => setApproveSignOff(e.target.checked)}
              />
              <span>I approve and sign off this verified brief scope for kickoff</span>
            </label>

            {approveSignOff && (
              <input
                type="text"
                value={signOffNote}
                onChange={e => setSignOffNote(e.target.value)}
                placeholder="Optional sign-off note (e.g., Approved for Phase 1 MVP)"
                className="share-input"
              />
            )}

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              disabled={submitting}
              style={{ width: '100%' }}
            >
              {submitting
                ? 'Verifying & Saving…'
                : approveSignOff
                  ? 'Submit Clarifications & Sign Off Brief →'
                  : 'Submit Verified Reply →'}
            </button>
          </form>
        </div>

        {(doc.audit_trail || []).length > 0 && (
          <section className="glass-card share-panel" style={{ marginTop: 16 }}>
            <span className="card-tag">TIMESTAMPED APPROVAL &amp; AUDIT TRAIL</span>
            <div className="activity-timeline-box" style={{ borderTop: 0, paddingTop: 6 }}>
              {doc.audit_trail.map((ev, idx) => (
                <div key={idx} className="timeline-item">
                  <code>{String(ev.timestamp || '').slice(0, 19).replace('T', ' ')}</code>
                  <strong>{ev.actor} · {ev.action}</strong>
                  <span>{ev.detail}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
