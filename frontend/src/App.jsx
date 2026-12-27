import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import './App.css'
import { API_BASE, SAMPLE_REQUESTS, analyzeClientFallback, recomputeDynamicReadiness } from './data/samplesAndLexicon'
import LandingView from './components/LandingView'
import AuthView from './components/AuthView'
import { AUTH_GALLERY_URLS } from './components/FloatingAuthPhotosBackdrop'
import WorkspaceBackdrop from './components/WorkspaceBackdrop'
import WorkspaceView from './components/WorkspaceView'
import ProvenanceExplainerView from './components/ProvenanceExplainerView'
import DraftLedgerView from './components/DraftLedgerView'
import ContradictionsAndRadarView from './components/ContradictionsAndRadarView'
import TraceabilityAndVersionsView from './components/TraceabilityAndVersionsView'
import HandoverView from './components/HandoverView'
import IntegrationsHubView from './components/IntegrationsHubView'
import ShareClientView from './components/ShareClientView'

// Lazy-load Three.js / @react-three/fiber so landing & studio load instantaneously
const loadLabChunk = () => import('./components/ArchitectureLabView')
const ArchitectureLabView = lazy(loadLabChunk)

const NAV_ITEMS = [
  { id: 'studio', icon: '◈', label: 'BriefReady Studio', group: 'CORE WORKFLOW', tag: 'LIVE' },
  { id: 'radar', icon: '⌖', label: 'Conflicts & Radar', group: 'INTELLIGENCE', tag: 'RADAR' },
  { id: 'trace', icon: '⊞', label: 'Traceability & Diff', group: 'INTELLIGENCE' },
  { id: 'xai', icon: '⬡', label: 'Readiness & XAI', group: 'INTELLIGENCE', tag: '9-AXIS' },
  { id: 'integrations', icon: '⇄', label: 'Intake & Sprint Sync', group: 'DELIVERY', tag: 'NEW' },
  { id: 'handover', icon: '▤', label: 'Developer Handover', group: 'DELIVERY', tag: 'PDF/MD' },
  { id: 'lab', icon: '❖', label: '3D Verifier & Orbit', group: 'VISUALIZATION', tag: '3D' },
  { id: 'ledger', icon: '◷', label: 'Draft Ledger', group: 'DELIVERY' },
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

const SESSION_UI_KEY = 'briefready_session_ui'
const VALID_SCREENS = new Set(['landing', 'auth', 'workspace'])
const VALID_PAGES = new Set(NAV_ITEMS.map(n => n.id))

function readSessionUi() {
  try {
    const raw = sessionStorage.getItem(SESSION_UI_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    return {
      screen: VALID_SCREENS.has(parsed.screen) ? parsed.screen : 'landing',
      page: VALID_PAGES.has(parsed.page) ? parsed.page : 'studio',
      rawInput: typeof parsed.rawInput === 'string' && parsed.rawInput.length > 0 ? parsed.rawInput : SAMPLE_REQUESTS[0].text,
      scrubPii: Boolean(parsed.scrubPii),
      domainOverride: typeof parsed.domainOverride === 'string' ? parsed.domainOverride : '',
      analysis: parsed.analysis && Array.isArray(parsed.analysis.triaged_points) ? parsed.analysis : null,
    }
  } catch {
    return null
  }
}

export default function App() {
  const savedSessionRef = useRef(readSessionUi())
  const analyzeSeqRef = useRef(0)
  const followUpSeqRef = useRef(0)
  const compareSeqRef = useRef(0)

  const [shareToken, setShareToken] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('share') || ''
    } catch {
      return ''
    }
  })
  const [screen, setScreen] = useState(() => savedSessionRef.current?.screen || 'landing') // 'landing' | 'auth' | 'workspace'
  const [authMode, setAuthMode] = useState('login')
  const [page, setPage] = useState(() => savedSessionRef.current?.page || 'studio')
  const [authToken, setAuthToken] = useState(readToken)
  const [userSession, setUserSession] = useState(readStoredUser)

  const [rawInput, setRawInput] = useState(() => savedSessionRef.current?.rawInput || SAMPLE_REQUESTS[0].text)
  const [scrubPii, setScrubPii] = useState(() => savedSessionRef.current?.scrubPii || false)
  const [domainOverride, setDomainOverride] = useState(() => savedSessionRef.current?.domainOverride || '')
  const [loading, setLoading] = useState(false)
  const [followUpLoading, setFollowUpLoading] = useState(false)
  const [compareLoading, setCompareLoading] = useState(false)
  const [focusedPointId, setFocusedPointId] = useState(null)
  const [serviceOnline, setServiceOnline] = useState(false)
  const [dbInfo, setDbInfo] = useState(null)
  const [lexiconCount, setLexiconCount] = useState(168)
  const [analysis, setAnalysis] = useState(
    () => savedSessionRef.current?.analysis || analyzeClientFallback(SAMPLE_REQUESTS[0].text, false),
  )
  const [history, setHistory] = useState(readLedger)

  useEffect(() => {
    try {
      sessionStorage.setItem(
        SESSION_UI_KEY,
        JSON.stringify({
          screen,
          page,
          rawInput,
          scrubPii,
          domainOverride,
          analysis,
        }),
      )
    } catch {
      // ignore session quota errors
    }
  }, [screen, page, rawInput, scrubPii, domainOverride, analysis])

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
    // Preload 3D Lab chunk & Sign-In WebP gallery quietly on idle for instant navigation
    const timer = window.setTimeout(() => {
      loadLabChunk().catch(() => {})
      AUTH_GALLERY_URLS.forEach(url => {
        const img = new Image()
        img.decoding = 'async'
        img.src = url
      })
    }, 1200)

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

    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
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

  async function runAnalysis(textToAnalyze, piiFlag = scrubPii, nextDomain = domainOverride) {
    const clean = (textToAnalyze || '').trim()
    if (clean.length < 3) return
    const seq = ++analyzeSeqRef.current
    setLoading(true)
    try {
      const headers = { 'Content-Type': 'application/json' }
      if (authToken) headers.Authorization = `Bearer ${authToken}`
      const payload = {
        raw_request: clean,
        scrub_pii: piiFlag,
        channel_format: 'whatsapp',
      }
      if (nextDomain) payload.domain_override = nextDomain
      const res = await fetch(`${API_BASE}/api/analyze`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('API unavailable')
      const data = await res.json()
      if (seq !== analyzeSeqRef.current) return
      setServiceOnline(true)
      setAnalysis(data)
      if (authToken) {
        loadServerBriefs(authToken)
      } else {
        saveLocalLedger(data)
      }
    } catch {
      if (seq !== analyzeSeqRef.current) return
      const local = analyzeClientFallback(clean, piiFlag, nextDomain || null)
      setAnalysis(local)
      saveLocalLedger(local)
    } finally {
      if (seq === analyzeSeqRef.current) setLoading(false)
    }
  }

  async function runFollowUpReply(clientReply, turnLabel = 'WhatsApp Reply #2') {
    if (!analysis || !clientReply || clientReply.trim().length < 2) return
    const seq = ++followUpSeqRef.current
    setFollowUpLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/analyze/follow-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_analysis: analysis,
          client_reply: clientReply.trim(),
          turn_label: turnLabel,
          scrub_pii: scrubPii,
          domain_override: domainOverride || null,
        }),
      })
      if (!res.ok) throw new Error('Follow-up API unavailable')
      const data = await res.json()
      if (seq !== followUpSeqRef.current) return
      setServiceOnline(true)
      setAnalysis(data)
      saveLocalLedger(data)
    } catch {
      if (seq !== followUpSeqRef.current) return
      const combined = `${analysis.original_request}\n\n[${turnLabel}]: ${clientReply.trim()}`
      const localMerged = analyzeClientFallback(combined, scrubPii, domainOverride || null)
      const nextTurns = [
        ...(analysis.conversation_turns || []),
        {
          turn_index: (analysis.conversation_turns?.length || 1) + 1,
          sender: 'client_reply',
          label: turnLabel,
          raw_message: clientReply.trim(),
          processed_message: clientReply.trim(),
          resolved_questions: [],
          new_confirmed_count: localMerged.triaged_points.filter(p => p.status === 'confirmed').length,
          clarity_after: localMerged.clarity_score,
        },
      ]
      const updated = recomputeDynamicReadiness({
        ...localMerged,
        conversation_turns: nextTurns,
        versions: [
          ...(analysis.versions || []),
          ...(localMerged.versions || []).map(v => ({
            ...v,
            version_id: `v${(analysis.versions?.length || 1) + 1}.0`,
            label: `v${(analysis.versions?.length || 1) + 1}.0 — ${turnLabel}`,
          })),
        ],
      })
      setAnalysis(updated)
      saveLocalLedger(updated)
    } finally {
      if (seq === followUpSeqRef.current) setFollowUpLoading(false)
    }
  }

  async function runScopeCompare(revisedText) {
    if (!analysis || !revisedText || revisedText.trim().length < 3) return
    const seq = ++compareSeqRef.current
    setCompareLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/analyze/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base_analysis: analysis,
          revised_request: revisedText.trim(),
          scrub_pii: scrubPii,
          domain_override: domainOverride || null,
        }),
      })
      if (!res.ok) throw new Error('Compare API unavailable')
      const data = await res.json()
      if (seq !== compareSeqRef.current) return
      setServiceOnline(true)
      setAnalysis(data)
      saveLocalLedger(data)
    } catch {
      if (seq !== compareSeqRef.current) return
      const revisedLocal = analyzeClientFallback(revisedText.trim(), scrubPii, domainOverride || null)
      const beforeTitles = new Set(analysis.triaged_points.filter(p => p.status === 'confirmed').map(p => p.title))
      const afterTitles = new Set(revisedLocal.triaged_points.filter(p => p.status === 'confirmed').map(p => p.title))
      const added = [...afterTitles].filter(t => !beforeTitles.has(t))
      const removed = [...beforeTitles].filter(t => !afterTitles.has(t))
      const diffObj = {
        before_score: analysis.clarity_score,
        after_score: revisedLocal.clarity_score,
        score_delta: revisedLocal.clarity_score - analysis.clarity_score,
        added_requirements: added,
        removed_requirements: removed,
        modified_requirements: [],
        constraint_shifts: [],
        scope_creep_warnings: added.length >= 2 ? [`Added ${added.length} new requirements compared to baseline.`] : [],
        side_by_side: [],
        summary: `Offline Diff: +${added.length} added, -${removed.length} removed.`,
      }
      setAnalysis({ ...revisedLocal, scope_diff: diffObj, versions: [...(analysis.versions || []), ...(revisedLocal.versions || [])] })
    } finally {
      if (seq === compareSeqRef.current) setCompareLoading(false)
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

  if (shareToken) {
    return (
      <ShareClientView
        token={shareToken}
        onExitToStudio={() => {
          setShareToken('')
          try {
            window.history.replaceState({}, '', window.location.pathname)
          } catch {
            // ignore
          }
          setScreen('workspace')
          setPage('studio')
        }}
      />
    )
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

  const stageMap = { studio: 0, radar: 1, trace: 2, integrations: 3, lab: 2, xai: 3, handover: 4, ledger: 4 }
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

        {['CORE WORKFLOW', 'INTELLIGENCE', 'DELIVERY', 'VISUALIZATION'].map(group => (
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
              domainOverride={domainOverride}
              setDomainOverride={setDomainOverride}
              loading={loading}
              followUpLoading={followUpLoading}
              analysis={analysis}
              userSession={userSession}
              dbInfo={dbInfo}
              focusedPointId={focusedPointId}
              setFocusedPointId={setFocusedPointId}
              onAnalyze={runAnalysis}
              onFollowUpReply={runFollowUpReply}
              onUpdateAnalysis={setAnalysis}
              onSaveDraft={persistDraft}
              onOpenLab={() => setPage('lab')}
              onOpenXai={() => setPage('xai')}
              onOpenRadar={() => setPage('radar')}
              onOpenTraceability={() => setPage('trace')}
              onOpenHandover={() => setPage('handover')}
            />
          )}

          {page === 'radar' && (
            <ContradictionsAndRadarView
              analysis={analysis}
              onUpdateAnalysis={setAnalysis}
              onBack={() => setPage('studio')}
            />
          )}

          {page === 'trace' && (
            <TraceabilityAndVersionsView
              analysis={analysis}
              compareLoading={compareLoading}
              onCompareScope={runScopeCompare}
              onUpdateAnalysis={setAnalysis}
              onJumpToQuote={pid => {
                if (pid) setFocusedPointId(pid)
                setPage('studio')
              }}
              onBack={() => setPage('studio')}
            />
          )}

          {page === 'integrations' && (
            <IntegrationsHubView
              analysis={analysis}
              onLoadAnalysisToStudio={(item, switchPage) => {
                if (!item) return
                setRawInput(item.original_request || rawInput)
                setAnalysis(item)
                if (switchPage) setPage('studio')
              }}
              onTestSampleInStudio={txt => {
                setRawInput(txt)
                setDomainOverride('')
                setPage('studio')
                runAnalysis(txt, scrubPii, '')
              }}
              onBack={() => setPage('studio')}
            />
          )}

          {page === 'handover' && (
            <HandoverView
              analysis={analysis}
              onBack={() => setPage('studio')}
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
                onLoadSample={txt => {
                  setRawInput(txt)
                  setDomainOverride('')
                  runAnalysis(txt, scrubPii, '')
                }}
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
