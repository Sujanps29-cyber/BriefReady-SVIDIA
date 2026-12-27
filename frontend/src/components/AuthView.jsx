import { useState } from 'react'
import { motion } from 'framer-motion'
import { API_BASE } from '../data/samplesAndLexicon'
import FloatingAuthPhotosBackdrop from './FloatingAuthPhotosBackdrop'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DEMO_EMAIL = 'demo@briefready.app'
const DEMO_PASSWORD = 'Demo@2026'

export default function AuthView({
  initialMode = 'login',
  dbInfo,
  onBackLanding,
  onContinueGuest,
  onAuthenticated,
}) {
  const [mode, setMode] = useState(initialMode)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Freelancer')
  const [password, setPassword] = useState('')
  const [showPwd, setShowPwd] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const mongoLive = dbInfo?.mode === 'mongodb_atlas' && dbInfo?.connected

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    const cleanEmail = email.trim().toLowerCase()
    if (mode === 'register' && fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).')
      return
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const body =
        mode === 'login'
          ? { email: cleanEmail, password }
          : { full_name: fullName.trim(), email: cleanEmail, password, role }

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Authentication failed. Check your details.')
      }
      onAuthenticated(data.token, data.user, data.storage)
    } catch (err) {
      setError(err.message || 'Could not reach the backend server.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-shell">
      <FloatingAuthPhotosBackdrop />

      <header className="auth-topbar">
        <button type="button" className="brand" onClick={onBackLanding}>
          <span className="brand-symbol">B</span>
          <span className="brand-wordmark">
            BriefReady
            <small>TEAM SVIDIA · CLOUD ACCOUNTS</small>
          </span>
        </button>

        <div className="landing-nav-actions">
          <span className="service-status">
            <i className={mongoLive ? 'on' : 'off'} />
            <span>{mongoLive ? 'MONGODB ATLAS LIVE' : 'LOCAL DB FALLBACK'}</span>
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackLanding}>
            ← Back
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onContinueGuest}>
            Guest Demo →
          </button>
        </div>
      </header>

      <main className="auth-container">
        <motion.section
          className="auth-card"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <div className="auth-tabs">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login')
                setError('')
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register')
                setError('')
              }}
            >
              Create Account
            </button>
          </div>

          <div className="auth-header">
            <h2>{mode === 'login' ? 'Welcome back.' : 'Create your workspace.'}</h2>
            <p>
              {mode === 'login'
                ? 'Sign in to sync your verified briefs, checklists, and client questions across sessions.'
                : `Backed by ${mongoLive ? 'MongoDB Atlas' : 'local database fallback (connect MONGO_URI for Atlas)'} with salted PBKDF2-SHA256 security.`}
            </p>
          </div>

          {error && <div className="error-banner">{error}</div>}

          {mode === 'login' && (
            <div className="demo-creds-box" aria-label="Demo Account Credentials">
              <div>
                <small>JUDGE DEMO ACCOUNT (OPTIONAL — GUEST MODE ALSO OPEN)</small>
                <div className="demo-creds-lines">
                  <span>Email: <code>{DEMO_EMAIL}</code></span>
                  <span>Password: <code>{DEMO_PASSWORD}</code></span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEmail(DEMO_EMAIL)
                  setPassword(DEMO_PASSWORD)
                  setError('')
                }}
              >
                Fill Demo
              </button>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <label className="auth-field">
                <span>Full Name</span>
                <input
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g., Sujan PS"
                  autoComplete="name"
                />
              </label>
            )}

            <label className="auth-field">
              <span>Email Address</span>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@domain.com"
                autoComplete="email"
              />
            </label>

            {mode === 'register' && (
              <label className="auth-field">
                <span>Primary Role</span>
                <select value={role} onChange={e => setRole(e.target.value)}>
                  <option value="Freelancer">Freelancer / Indie Builder</option>
                  <option value="Agency Lead">Agency Lead / Coordinator</option>
                  <option value="Product Manager">Product Manager</option>
                  <option value="Student Builder">Student / Hackathon Team</option>
                </select>
              </label>
            )}

            <label className="auth-field">
              <div className="auth-pwd-label">
                <span>Password</span>
                <button
                  type="button"
                  className="text-toggle-btn"
                  onClick={() => setShowPwd(v => !v)}
                >
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary auth-submit-btn"
              disabled={submitting}
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In to BriefReady →'
                  : 'Create Free Account →'}
            </button>
          </form>

          <div className="auth-guest-divider">
            <span>or evaluate instantly without signing in</span>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={onContinueGuest}
          >
            Continue as Guest (Full Studio Access) →
          </button>

          <div className="auth-switch-footer">
            {mode === 'login' ? (
              <span>
                New to BriefReady?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register')
                    setError('')
                  }}
                >
                  Create an account
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setError('')
                  }}
                >
                  Sign in
                </button>
              </span>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  )
}
