import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' }
  }

  componentDidCatch(error) {
    console.error('BriefReady UI Boundary:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#070709',
          color: '#f5f5f7',
          padding: 24,
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
        }}>
          <div style={{
            maxWidth: 520,
            padding: 28,
            borderRadius: 14,
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(18,19,27,0.92)',
          }}>
            <small style={{ color: '#d4a853', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.08em' }}>
              RECOVERY GUARD · BRIEFREADY
            </small>
            <h2 style={{ margin: '8px 0' }}>Something interrupted this view</h2>
            <p style={{ color: '#a1a1b0', fontSize: 13 }}>{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.removeItem('briefready_session_ui')
                } catch {
                  // ignore
                }
                window.location.assign('/')
              }}
              style={{
                marginTop: 12,
                padding: '10px 18px',
                borderRadius: 7,
                border: 0,
                background: '#f5f5f7',
                color: '#0b0b10',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Reload BriefReady Safely
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
