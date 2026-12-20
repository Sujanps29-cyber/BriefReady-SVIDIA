import { motion } from 'framer-motion'

export default function DraftLedgerView({
  history,
  userSession,
  dbInfo,
  onLoadDraft,
  onDeleteDraft,
  onClearHistory,
  onGoAuth,
  onBackStudio,
}) {
  const mongoLive = dbInfo?.mode === 'mongodb_atlas' && dbInfo?.connected

  return (
    <motion.div
      className="ledger-shell"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="section-head-row">
        <div>
          <span className="eyebrow">
            {userSession
              ? mongoLive
                ? `MONGODB ATLAS SYNCED · ${userSession.email.toUpperCase()}`
                : `ACCOUNT PERSISTENCE · ${userSession.email.toUpperCase()}`
              : 'LOCAL BROWSER PERSISTENCE · SIGN IN FOR CLOUD SYNC'}
          </span>
          <h2>Analyzed Brief Ledger</h2>
          <p className="muted-sub">
            Compare Scope Clarity Scores across tested requests, reload any saved draft into the
            Studio, or sync across sessions with your account.
          </p>
        </div>
        <div className="lab-actions">
          {!userSession && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onGoAuth('login')}>
              Sign In to Sync
            </button>
          )}
          {history.length > 0 && !userSession && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClearHistory}>
              Clear Local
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
            Every request you analyze in the Studio is saved automatically so you can reopen and
            edit it anytime.
          </p>
        </div>
      ) : (
        <div className="ledger-grid">
          {history.map(item => (
            <article key={item.analysis_id} className="glass-card ledger-card">
              <div className="ledger-top">
                <span className="meta-chip">
                  {(() => {
                    if (!item.savedAt) return 'Saved'
                    const dt = new Date(item.savedAt)
                    return Number.isNaN(dt.getTime())
                      ? item.savedAt
                      : dt.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
                  })()}{' '}
                  {item.storage === 'mongodb_atlas' ? '· Atlas' : ''}
                </span>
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
              <p className="ledger-quote">
                “{item.original_request.slice(0, 150)}
                {item.original_request.length > 150 ? '…' : ''}”
              </p>
              <div className="ledger-stats">
                <span>Confirmed: {item.triaged_points.filter(p => p.status === 'confirmed').length}</span>
                <span>Unclear: {item.triaged_points.filter(p => p.status === 'unclear').length}</span>
                <span>Missing: {item.triaged_points.filter(p => p.status === 'missing').length}</span>
              </div>
              <div className="export-row-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onLoadDraft(item)}
                >
                  Reload →
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onDeleteDraft(item.analysis_id)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </motion.div>
  )
}
