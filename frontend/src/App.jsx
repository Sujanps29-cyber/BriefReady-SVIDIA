import { useEffect, useState } from 'react'
import './App.css'
import { API_BASE, SAMPLE_REQUESTS, analyzeClientFallback } from './data/samplesAndLexicon'
import LandingView from './components/LandingView'
import WorkspaceBackdrop from './components/WorkspaceBackdrop'
import WorkspaceView from './components/WorkspaceView'
import ArchitectureLabView from './components/ArchitectureLabView'
import ProvenanceExplainerView from './components/ProvenanceExplainerView'
import DraftLedgerView from './components/DraftLedgerView'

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

export default function App() {
  const [screen, setScreen] = useState('landing') // 'landing' | 'workspace'
  const [page, setPage] = useState('studio')
  const [rawInput, setRawInput] = useState(SAMPLE_REQUESTS[0].text)
  const [scrubPii, setScrubPii] = useState(false)
  const [loading, setLoading] = useState(false)
  const [serviceOnline, setServiceOnline] = useState(false)
  const [lexiconCount, setLexiconCount] = useState(160)
  const [analysis, setAnalysis] = useState(() => analyzeClientFallback(SAMPLE_REQUESTS[0].text, false))
  const [history, setHistory] = useState(readLedger)

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (data?.status === 'online') {
          setServiceOnline(true)
          if (data.lexicon_terms) setLexiconCount(data.lexicon_terms)
        }
      })
      .catch(() => {})
  }, [])

  function saveToLedger(item) {
    const entry = {
      ...item,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    setHistory(prev => {
      const filtered = prev.filter(x => x.original_request !== entry.original_request)
      const next = [entry, ...filtered].slice(0, 14)
      try {
        localStorage.setItem('briefready_svidia_ledger', JSON.stringify(next))
      } catch {
        // Ignore storage quota
      }
      return next
    })
  }

  async function runAnalysis(textToAnalyze, piiFlag = scrubPii) {
    const clean = (textToAnalyze || '').trim()
    if (!clean) return
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/api/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      saveToLedger(data)
    } catch {
      const local = analyzeClientFallback(clean, piiFlag)
      setAnalysis(local)
      saveToLedger(local)
    } finally {
      setLoading(false)
    }
  }

  if (screen === 'landing') {
    return (
      <LandingView
        serviceOnline={serviceOnline}
        lexiconCount={lexiconCount}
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
            <i className={`dot-live ${serviceOnline ? 'on' : 'local'}`} />
            <span>{serviceOnline ? 'FASTAPI VERIFIER LIVE' : 'CLIENT VERIFIER READY'}</span>
          </div>
          <small>
            Zero-hallucination substring gate active · {lexiconCount}+ ambiguity rules loaded.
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
              onAnalyze={runAnalysis}
              onUpdateAnalysis={setAnalysis}
              onOpenLab={() => setPage('lab')}
              onOpenXai={() => setPage('xai')}
            />
          )}

          {page === 'lab' && (
            <ArchitectureLabView
              analysis={analysis}
              lexiconCount={lexiconCount}
              onBackStudio={() => setPage('studio')}
            />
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
              onLoadDraft={item => {
                setRawInput(item.original_request)
                setAnalysis(item)
                setPage('studio')
              }}
              onClearHistory={() => {
                setHistory([])
                try {
                  localStorage.removeItem('briefready_svidia_ledger')
                } catch {
                  // ignore
                }
              }}
              onBackStudio={() => setPage('studio')}
            />
          )}
        </main>
      </div>
    </div>
  )
}
