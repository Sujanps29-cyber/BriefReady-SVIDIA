import { motion } from 'framer-motion'

export default function DraftLedgerView({ history, onLoadDraft, onClearHistory, onBackStudio }) {
  return (
    <motion.div
      className="ledger-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="section-head-row">
        <div>
          <span className="eyebrow">LOCAL BROWSER PERSISTENCE · ZERO AUTH REQUIRED</span>
          <h2>Analyzed Brief Ledger</h2>
          <p className="muted-sub">
            Compare Scope Clarity Scores across tested requests or reload any saved draft into the
            Studio for editing.
          </p>
        </div>
        <div className="lab-actions">
          {history.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearHistory}>
              Clear Ledger
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onBackStudio}>
            New Brief Review →
          </button>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="glass-card" style={{ padding: 28 }}>
          <h3>No Saved Drafts Yet</h3>
          <p className="muted-sub">
            Every request you analyze in the Studio is stored locally in your browser so you can
            reopen and edit it anytime.
          </p>
        </div>
      ) : (
        <div className="ledger-grid">
          {history.map(item => (
            <article key={item.analysis_id} className="glass-card ledger-card">
              <div className="ledger-top">
                <span className="meta-chip">{item.savedAt}</span>
                <span
                  className={`clarity-pill ${
                    item.clarity_score >= 75
                      ? 'high'
                      : item.clarity_score >= 40
                        ? 'mid'
                        : 'low'
                  }`}
                >
                  {item.clarity_score}% Clarity
                </span>
              </div>
              <p className="ledger-quote">“{item.original_request.slice(0, 150)}{item.original_request.length > 150 ? '…' : ''}”</p>
              <div className="ledger-stats">
                <span>Confirmed: {item.triaged_points.filter(p => p.status === 'confirmed').length}</span>
                <span>Unclear: {item.triaged_points.filter(p => p.status === 'unclear').length}</span>
                <span>Missing: {item.triaged_points.filter(p => p.status === 'missing').length}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ width: '100%' }}
                onClick={() => onLoadDraft(item)}
              >
                Reload into Studio →
              </button>
            </article>
          ))}
        </div>
      )}
    </motion.div>
  )
}
