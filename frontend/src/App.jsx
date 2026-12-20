import { Suspense, lazy, useEffect, useState } from 'react'
import './App.css'
import { API_BASE, SAMPLE_REQUESTS, analyzeClientFallback } from './data/samplesAndLexicon'
import LandingView from './components/LandingView'
import AuthView from './components/AuthView'
import WorkspaceBackdrop from './components/WorkspaceBackdrop'
import WorkspaceView from './components/WorkspaceView'
import ProvenanceExplainerView from './components/ProvenanceExplainerView'
import DraftLedgerView from './components/DraftLedgerView'

// Lazy-load Three.js / @react-three/fiber so landing & studio load instantaneously
const ArchitectureLabView = lazy(() => import('./components/ArchitectureLabView'))

const NAV_ITEMS = [
  { id: 'studio', icon: '◈', label: 'BriefReady Studio', group: 'CORE WORKFLOW', tag: 'LIVE' },
  { id: 'lab', icon: '❖', label: '3D Verifier Lab', group: 'INTELLIGENCE' },
  { id: 'xai', icon: '⬡', label: 'Clarity & Provenance', group: 'INTELLIGENCE', tag: 'XAI' },
  { id: 'ledger', icon: '◷', label: 'Draft Ledger', group: 'INTELLIGENCE' },
]

function readLedger() {
  try {
    const raw = localStorage.getItem('briefready_svidia_ledger')
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function readToken() {
  try {
    return localStorage.getItem('briefready_auth_token') || ''
  } catch {
    return ''
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem('briefready_user_session')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export default function App() {
  const [screen, setScreen] = useState('landing') // 'landing' | 'auth' | 'workspace'
  const [authMode, setAuthMode] = useState('login')
  const [page, setPage] = useState('studio')
  const [authToken, setAuthToken] = useState(readToken)
  const [userSession, setUserSession] = useState(readStoredUser)

  const [rawInput, setRawInput] = useState(SAMPLE_REQUESTS[0].text)
  const [scrubPii, setScrubPii] = useState(false)
  const [loading, setLoading] = useState(false)
  const [serviceOnline, setServiceOnline] = useState(false)
  const [dbInfo, setDbInfo] = useState(null)
  const [lexiconCount, setLexiconCount] = useState(168)
  const [analysis, setAnalysis] = useState(() => analyzeClientFallback(SAMPLE_REQUESTS[0].text, false))
  const [history, setHistory] = useState(readLedger)

  async function loadServerBriefs(token) {
    if (!token) return
    try {
      const res = await fetch(`${API_BASE}/api/briefs`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return
      const data = await res.json()
      if (Array.isArray(data.briefs) && data.briefs.length > 0) {
        setHistory(data.briefs)
      }
    } catch {
      // Keep local fallback
    }
  }

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.status === 'online') {
          setServiceOnline(true)
          if (data.lexicon_terms) setLexiconCount(data.lexicon_terms)
          if (data.database) setDbInfo(data.database)
        }
      })
      .catch(() => {})

    const token = readToken()
    if (!token) return
    fetch(`${API_BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async res => {
        if (!res.ok) throw new Error('expired')
        return res.json()
      })
      .then(data => {
        setUserSession(data.user)
        if (data.database) setDbInfo(data.database)
        try {
          localStorage.setItem('briefready_user_session', JSON.stringify(data.user))
        } catch {
          // ignore
        }
        loadServerBriefs(token)
      })
      .catch(() => {
        setAuthToken('')
        setUserSession(null)
        try {
          localStorage.removeItem('briefready_auth_token')
          localStorage.removeItem('briefready_user_session')
        } catch {
          // ignore
        }
      })
  }, [])

  function saveLocalLedger(item) {
    const entry = {
      ...item,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setHistory(prev => {
      const filtered = prev.filter(x => x.analysis_id !== entry.analysis_id && x.original_request !== entry.original_request)
      const next = [entry, ...filtered].slice(0, 20)
      try {
        localStorage.setItem('briefready_svidia_ledger', JSON.stringify(next))
      } catch {
        // Ignore storage quota
      }
      return next
    })
  }

  async function persistDraft(item) {
    saveLocalLedger(item)
    if (!authToken) return
    try {
      const res = await fetch(`${API_BASE}/api/briefs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ payload: item }),
      })
      if (res.ok) {
        loadServerBriefs(authToken)
      }
    } catch {
      // local copy already saved
    }
  }

  async function deleteDraft(briefId) {
    setHistory(prev => {
      const next = prev.filter(x => x.analysis_id !== briefId)
      try {
        localStorage.setItem('briefready_svidia_ledger', JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
    if (!authToken) return
    try {
      await fetch(`${API_BASE}/api/briefs/${encodeURIComponent(briefId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      })
    } catch {
      // ignore
    }
  }

  async function runAnalysis(textToAnalyze, piiFlag = scrubPii) {
    const clean = (textToAnalyze || '').trim()
    if (!clean) return
    setLoading(true)
    try {
      const headers = { 'Content-Type': 'application/json' }
      if (authToken) headers.Authorization = `Bearer ${authToken}`
      const res = await fetch(`${API_BASE}/api/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          raw_request: clean,
          scrub_pii: piiFlag,
          channel_format: 'whatsapp',
        }),
      })
      if (!res.ok) throw new Error('API unavailable')
      const data = await res.json()
      setServiceOnline(true)
      setAnalysis(data)
      if (authToken) {
        loadServerBriefs(authToken)
      } else {
        saveLocalLedger(data)
      }
    } catch {
      const local = analyzeClientFallback(clean, piiFlag)
      setAnalysis(local)
      saveLocalLedger(local)
    } finally {
      setLoading(false)
    }
  }

  function handleAuthenticated(token, user) {
    setAuthToken(token)
    setUserSession(user)
    try {
      localStorage.setItem('briefready_auth_token', token)
      localStorage.setItem('briefready_user_session', JSON.stringify(user))
    } catch {
      // ignore
    }
    loadServerBriefs(token)
    setScreen('workspace')
    setPage('studio')
  }

  async function handleSignOut() {
    if (authToken) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        })
      } catch {
        // ignore
      }
    }
    setAuthToken('')
    setUserSession(null)
    try {
      localStorage.removeItem('briefready_auth_token')
      localStorage.removeItem('briefready_user_session')
    } catch {
      // ignore
    }
    setHistory(readLedger())
  }

  if (screen === 'auth') {
    return (
      <AuthView
        initialMode={authMode}
        dbInfo={dbInfo}
        onBackLanding={() => setScreen('landing')}
        onContinueGuest={() => {
          setScreen('workspace')
          setPage('studio')
        }}
        onAuthenticated={handleAuthenticated}
      />
    )
  }

  if (screen === 'landing') {
    return (
      <LandingView
        serviceOnline={serviceOnline}
        dbInfo={dbInfo}
        userSession={userSession}
        lexiconCount={lexiconCount}
        onGoAuth={m => {
          setAuthMode(m)
          setScreen('auth')
        }}
        onEnterStudio={() => {
          setScreen('workspace')
          setPage('studio')
          runAnalysis(rawInput, scrubPii)
        }}
        onQuickAnalyze={txt => {
          setRawInput(txt)
          setScreen('workspace')
          setPage('studio')
          runAnalysis(txt, scrubPii)
        }}
        onOpenLab={() => {
          setScreen('workspace')
          setPage('lab')
        }}
      />
    )
  }

  const stageMap = { studio: 0, lab: 2, xai: 3, ledger: 4 }
  const mongoLive = dbInfo?.mode === 'mongodb_atlas' && dbInfo?.connected

  return (
    <div className="sidebar-shell">
      <WorkspaceBackdrop stage={stageMap[page] ?? 0} />

      <aside className="sidebar">
        <button
          type="button"
          className="brand"
          onClick={() => setScreen('landing')}
          title="Return to Landing Showcase"
        >
          <span className="brand-symbol">B</span>
          <span className="brand-wordmark">
            BriefReady
            <small>TEAM SVIDIA · BRIEF ENGINE</small>
          </span>
        </button>

        <div className="sidebar-badge-card">
          <div className="status-row">
            <i className={`dot-live ${mongoLive || serviceOnline ? 'on' : 'local'}`} />
            <span>
              {mongoLive
                ? 'MONGODB ATLAS LIVE'
                : serviceOnline
                  ? 'FASTAPI VERIFIER LIVE'
                  : 'CLIENT VERIFIER READY'}
            </span>
          </div>
          <small>
            Zero-hallucination substring gate · {lexiconCount}+ rules ·{' '}
            {mongoLive ? 'Atlas cloud sync active.' : 'Local persistence active.'}
          </small>
        </div>

        {['CORE WORKFLOW', 'INTELLIGENCE'].map(group => (
          <div key={group} className="nav-group">
            <div className="nav-heading">{group}</div>
            {NAV_ITEMS.filter(item => item.group === group).map(item => (
              <button
                key={item.id}
                type="button"
                className={`nav-link ${page === item.id ? 'selected' : ''}`}
                onClick={() => setPage(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
                {item.tag && <span className="nav-new">{item.tag}</span>}
              </button>
            ))}
          </div>
        ))}

        <div className="sidebar-spacer" />

        <div className="sidebar-promo">
          <strong>Zero-Assumptions Contract</strong>
          <p>
            Every confirmed requirement cites exact source text. Unsettled items lock as{' '}
            <code className="inline-code">To be confirmed</code>.
          </p>
          <button type="button" onClick={() => setScreen('landing')}>
            ← View Scroll Showcase
          </button>
        </div>

        {userSession ? (
          <div className="profile-row">
            <div className="profile-avatar">{userSession.full_name?.[0]?.toUpperCase() || 'U'}</div>
            <div className="profile-meta">
              <strong>{userSession.full_name}</strong>
              <small>{userSession.role || userSession.email}</small>
            </div>
            <button
              type="button"
              className="signout-btn"
              onClick={handleSignOut}
              title="Sign Out"
            >
              ⎋
            </button>
          </div>
        ) : (
          <div className="guest-auth-bar">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                setAuthMode('login')
                setScreen('auth')
              }}
            >
              Sign In / Cloud Sync
            </button>
          </div>
        )}
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Team SVIDIA</span>
            <b>/</b>
            <span>{NAV_ITEMS.find(n => n.id === page)?.label}</span>
          </div>
          <div className="topbar-right">
            {analysis && (
              <span className="service-status">
                <i className="on" />
                <span>CLARITY: {analysis.clarity_score}%</span>
              </span>
            )}
            {!userSession && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setAuthMode('register')
                  setScreen('auth')
                }}
              >
                Create Account
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setScreen('landing')}
            >
              Landing Page
            </button>
          </div>
        </header>

        <main className="page-content">
          {page === 'studio' && (
            <WorkspaceView
              rawInput={rawInput}
              setRawInput={setRawInput}
              scrubPii={scrubPii}
              setScrubPii={setScrubPii}
              loading={loading}
              analysis={analysis}
              userSession={userSession}
              dbInfo={dbInfo}
              onAnalyze={runAnalysis}
              onUpdateAnalysis={setAnalysis}
              onSaveDraft={persistDraft}
              onOpenLab={() => setPage('lab')}
              onOpenXai={() => setPage('xai')}
            />
          )}

          {page === 'lab' && (
            <Suspense
              fallback={
                <div className="glass-card" style={{ padding: 36, textAlign: 'center' }}>
                  <p className="muted-sub">Loading Interactive 3D Three.js Verifier Scene...</p>
                </div>
              }
            >
              <ArchitectureLabView
                analysis={analysis}
                lexiconCount={lexiconCount}
                onBackStudio={() => setPage('studio')}
              />
            </Suspense>
          )}

          {page === 'xai' && (
            <ProvenanceExplainerView
              analysis={analysis}
              onBackStudio={() => setPage('studio')}
            />
          )}

          {page === 'ledger' && (
            <DraftLedgerView
              history={history}
              userSession={userSession}
              dbInfo={dbInfo}
              onLoadDraft={item => {
                setRawInput(item.original_request)
                setAnalysis(item)
                setPage('studio')
              }}
              onDeleteDraft={deleteDraft}
              onClearHistory={() => {
                setHistory([])
                try {
                  localStorage.removeItem('briefready_svidia_ledger')
                } catch {
                  // ignore
                }
              }}
              onGoAuth={m => {
                setAuthMode(m)
                setScreen('auth')
              }}
              onBackStudio={() => setPage('studio')}
            />
          )}
        </main>
      </div>
    </div>
  )
}
