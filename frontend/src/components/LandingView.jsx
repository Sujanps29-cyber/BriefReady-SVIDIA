import { useState } from 'react'
import { motion } from 'framer-motion'
import ParticleFieldBackdrop from './ParticleFieldBackdrop'
import { SAMPLE_REQUESTS } from '../data/samplesAndLexicon'

export default function LandingView({
  onEnterStudio,
  onQuickAnalyze,
  onOpenLab,
  onGoAuth,
  userSession,
  dbInfo,
  serviceOnline,
  lexiconCount,
}) {
  const [quickInput, setQuickInput] = useState(SAMPLE_REQUESTS[0].text)
  const [quickError, setQuickError] = useState('')
  const mongoLive = dbInfo?.mode === 'mongodb_atlas' && dbInfo?.connected

  function handleQuickRun(e) {
    e.preventDefault()
    if (quickInput.trim().length < 3) {
      setQuickError('Please paste at least 3 characters or click "Try Bakery DM Sample".')
      return
    }
    setQuickError('')
    onQuickAnalyze(quickInput.trim())
  }

  return (
    <div className="landing-shell">
      <ParticleFieldBackdrop intensity={0.96} />

      <header className="landing-nav">
        <div className="brand">
          <span className="brand-symbol">B</span>
          <span className="brand-wordmark">
            BriefReady
            <small>TEAM SVIDIA · CODEWARRIORS 2026</small>
          </span>
        </div>

        <div className="landing-nav-actions">
          <span className="service-status">
            <i className={mongoLive || serviceOnline ? 'on' : 'off'} />
            <span>
              {mongoLive
                ? `MONGODB ATLAS LIVE · ${lexiconCount} RULES`
                : serviceOnline
                  ? `API LIVE · ${lexiconCount} LEXICON RULES`
                  : 'DETERMINISTIC ENGINE READY'}
            </span>
          </span>
          {userSession ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onEnterStudio()}>
              {userSession.full_name} →
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onGoAuth('login')}>
                Sign In
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onGoAuth('register')}>
                Create Account
              </button>
            </>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenLab}>
            3D Verifier Lab
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => onEnterStudio()}>
            Open Brief Studio →
          </button>
        </div>
      </header>

      <main className="landing-main">
        <motion.section
          className="landing-hero editorial-hero"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
        >
          <div className="editorial-hero-copy">
            <div className="eyebrow-pill">
              <span className="eyebrow-pulse" aria-hidden="true" />
              <span>EVIDENCE-GROUNDED BRIEF &amp; AMBIGUITY INTELLIGENCE</span>
            </div>

            <h1>
              Every vague request,
              <br />
              triaged
              <br />
              <em>against verbatim proof.</em>
            </h1>

            <p className="hero-lead">
              Paste any messy client chat or email. BriefReady separates{' '}
              <strong>Confirmed</strong> requirements from <strong>Unclear</strong> wording and{' '}
              <strong>Missing</strong> decisions—quoting exact source phrases, locking unresolved
              fields as <code className="inline-code">To be confirmed</code>, and generating
              copy-ready client questions without ever inventing assumptions.
            </p>

            <form className="hero-quick-form" onSubmit={handleQuickRun}>
              <textarea
                rows={2}
                value={quickInput}
                onChange={e => {
                  setQuickInput(e.target.value)
                  if (quickError) setQuickError('')
                }}
                placeholder='Paste any client request (e.g., "Build a modern website quickly.")'
                aria-label="Quick project request input"
              />
              {quickError && (
                <div className="quick-error-inline" role="alert">{quickError}</div>
              )}
              <div className="hero-quick-actions">
                <button type="submit" className="btn btn-primary btn-lg">
                  Analyze &amp; Open Studio →
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={() => onQuickAnalyze(SAMPLE_REQUESTS[1].text)}
                >
                  Try Bakery DM Sample
                </button>
              </div>
            </form>

            <div className="hero-pillars">
              <div>
                <strong>0% Silent Invention</strong>
                <span>Deterministic substring quote gate</span>
              </div>
              <div>
                <strong>{lexiconCount}+ Ambiguity Rules</strong>
                <span>Flags “modern”, “ASAP”, “simple”</span>
              </div>
              <div>
                <strong>Zero Login Barrier</strong>
                <span>Paste, edit &amp; copy in &lt; 30 seconds</span>
              </div>
            </div>
          </div>

          <div className="editorial-hero-stage" aria-hidden="true" />
        </motion.section>

        <motion.section
          className="landing-metrics-strip"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45 }}
        >
          <div>
            <strong>0.00%</strong>
            <span>Unanchored assumptions promoted as fact</span>
          </div>
          <div>
            <strong>3-State</strong>
            <span>Confirmed · Unclear · Missing classification</span>
          </div>
          <div>
            <strong className="mono-val">[start:end]</strong>
            <span>Exact character-offset quote provenance</span>
          </div>
          <div>
            <strong>6-Axis</strong>
            <span>Scope Clarity Meter &amp; P0/P1/P2 questions</span>
          </div>
        </motion.section>

        <motion.section
          className="landing-features"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
        >
          <article className="feature-card">
            <span className="card-tag emerald-tag">01 · EVIDENCE ANCHOR</span>
            <h3>Dual-Pane Quote Highlighting</h3>
            <p>
              Keeps the client’s original wording locked read-only beside the review. Click any brief
              requirement to highlight its exact verbatim source phrase.
            </p>
          </article>
          <article className="feature-card">
            <span className="card-tag gold-tag">02 · VAGUENESS RADAR</span>
            <h3>{lexiconCount}+ Term Ambiguity Lexicon</h3>
            <p>
              Detects subjective terms like <em>“modern”</em>, <em>“simple”</em>, and{' '}
              <em>“quickly”</em>, naming the exact engineering decision each phrase leaves open.
            </p>
          </article>
          <article className="feature-card">
            <span className="card-tag">03 · CHECKLIST LOCKS</span>
            <h3>Editable Brief &amp; Deliverables</h3>
            <p>
              Builds an editable brief and deliverables checklist strictly from confirmed details;
              missing decisions remain locked as <code className="inline-code">To be confirmed</code>.
            </p>
          </article>
          <article className="feature-card">
            <span className="card-tag">04 · 3D VERIFIER LAB</span>
            <h3>Interactive WebGL Architecture</h3>
            <p>
              Explore our Two-Pass Verifier-Gated Pipeline in real-time 3D alongside a 6-Axis Scope
              Readiness Waterfall and Substring Provenance Ledger.
            </p>
          </article>
        </motion.section>

        <motion.section
          className="kalki-safeguard-section"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
        >
          <div className="kalki-safeguard-copy">
            <span className="eyebrow">HUMAN AUTHORITY · ZERO HALLUCINATION CONTRACT</span>
            <h2>
              Unverified claims never pass.
              <br />
              Missing decisions lock for client review.
            </h2>
            <p>
              Every extracted requirement passes through BriefReady’s deterministic substring gate.
              Unanchored claims are rejected, optional local PII scrubbing masks emails and phones,
              and humans keep final edit and copy authority before any question reaches the client.
            </p>
          </div>
          <div className="kalki-orbit-spacer" aria-hidden="true" />
        </motion.section>

        <motion.section
          className="kalki-closing-section"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45 }}
        >
          <span className="eyebrow">TEAM SVIDIA · BRIEFREADY STUDIO</span>
          <h2>Ready to turn vague requests into verified briefs.</h2>
          <div className="landing-cta-row" style={{ justifyContent: 'center', marginTop: 18 }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => onEnterStudio()}>
              Enter BriefReady Studio →
            </button>
            <button type="button" className="btn btn-secondary btn-lg" onClick={onOpenLab}>
              Inspect 3D Verifier Engine
            </button>
          </div>
        </motion.section>
      </main>

      <footer className="footer">
        <span>BriefReady · Team SVIDIA (SUJAN PS, SHASHANK S, VARUN SHETTY, VIJAY DR, SUSHANTH SHETTY)</span>
        <span>CodeWarriors India 2026 · Round 3 — Final Product</span>
      </footer>
    </div>
  )
}
