import { useEffect, useRef } from 'react'

/**
 * 13 crystal-clear, 100% BriefReady-related visual cards orbiting in 3D perspective
 * space at 60fps with GPU transforms & pointer parallax — modeled on FindIt's
 * FloatingLostItemsBackdrop, matched to BriefReady's Obsidian/Gold/Emerald/Ice palette.
 */
const ORBIT_PHOTOS = [
  { id: 'blueprint', label: 'Architecture Blueprints', accent: 'ice', src: '/auth-gallery/blueprint-desk.jpg', rxPct: 0.42, baseY: -0.28, bobY: 0.08, speed: 0.42, phase: 0.0, tilt: -5 },
  { id: 'messaging', label: 'Verified Approvals', accent: 'emerald', src: '/auth-gallery/verified-messaging.jpg', rxPct: 0.44, baseY: 0.22, bobY: 0.09, speed: -0.37, phase: 1.0, tilt: 5 },
  { id: 'gantt', label: 'Milestone Timelines', accent: 'gold', src: '/auth-gallery/gantt-tablet.jpg', rxPct: 0.38, baseY: -0.08, bobY: 0.10, speed: 0.38, phase: 2.0, tilt: -6 },
  { id: 'padlock', label: 'PBKDF2 & Verifier Lock', accent: 'emerald', src: '/auth-gallery/security-padlock.jpg', rxPct: 0.44, baseY: 0.30, bobY: 0.07, speed: -0.36, phase: 3.1, tilt: 5 },
  { id: 'studio', label: '3-Pane Brief Studio', accent: 'ice', src: '/auth-gallery/studio-workspace.png', rxPct: 0.45, baseY: -0.31, bobY: 0.08, speed: -0.41, phase: 4.0, tilt: -4 },
  { id: 'regional', label: '5 Regional NLP Packs', accent: 'gold', src: '/auth-gallery/regional-nlp.png', rxPct: 0.39, baseY: 0.09, bobY: 0.10, speed: 0.47, phase: 4.9, tilt: 5 },
  { id: 'pipeline3d', label: '3D Verifier Pipeline', accent: 'gold', src: '/auth-gallery/pipeline-3d.png', rxPct: 0.44, baseY: -0.17, bobY: 0.09, speed: -0.43, phase: 0.6, tilt: 7 },
  { id: 'orbit3d', label: '3D Dependency Orbit', accent: 'ice', src: '/auth-gallery/dependency-orbit.png', rxPct: 0.41, baseY: 0.17, bobY: 0.10, speed: 0.40, phase: 1.7, tilt: -6 },
  { id: 'conflicts', label: 'Contradiction Radar', accent: 'crimson', src: '/auth-gallery/conflicts-radar.png', rxPct: 0.39, baseY: -0.35, bobY: 0.07, speed: 0.35, phase: 2.7, tilt: 4 },
  { id: 'svggraph', label: 'Dependency Graph', accent: 'emerald', src: '/auth-gallery/svg-dep-graph.png', rxPct: 0.45, baseY: 0.01, bobY: 0.12, speed: -0.38, phase: 3.7, tilt: -5 },
  { id: 'trace', label: 'Traceability Matrix', accent: 'ice', src: '/auth-gallery/traceability-matrix.png', rxPct: 0.38, baseY: 0.34, bobY: 0.06, speed: 0.44, phase: 4.7, tilt: 5 },
  { id: 'intake', label: 'Jira / Linear / Notion', accent: 'gold', src: '/auth-gallery/intake-sync.png', rxPct: 0.42, baseY: -0.11, bobY: 0.10, speed: -0.40, phase: 5.6, tilt: -4 },
  { id: 'signoff', label: 'Client Sign-Off Link', accent: 'emerald', src: '/auth-gallery/client-signoff.png', rxPct: 0.40, baseY: 0.26, bobY: 0.08, speed: 0.36, phase: 1.3, tilt: 6 },
  { id: 'chatsync', label: 'Multi-Turn Sync', accent: 'ice', src: '/auth-gallery/clarification-sync.jpg', rxPct: 0.37, baseY: -0.22, bobY: 0.10, speed: 0.34, phase: 0.3, tilt: -3 },
]

export default function FloatingAuthPhotosBackdrop() {
  const cardRefs = useRef([])
  const pointerRef = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reduced = motionQuery.matches
    let rafId = 0
    const startTime = performance.now()

    const onPointerMove = e => {
      pointerRef.current.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 34
      pointerRef.current.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 22
    }

    const renderFrame = now => {
      const t = reduced ? 0 : (now - startTime) / 1000
      const vw = window.innerWidth
      const vh = window.innerHeight
      const px = pointerRef.current.x
      const py = pointerRef.current.y

      ORBIT_PHOTOS.forEach((item, idx) => {
        const el = cardRefs.current[idx]
        if (!el) return

        const angle = item.phase + t * item.speed
        const x = Math.cos(angle) * (vw * item.rxPct) + px * 0.65
        const z = Math.sin(angle) // -1 (far) -> +1 (near)
        const y = (item.baseY + Math.sin(angle * 1.35 + item.phase) * item.bobY) * vh + py * 0.45

        const scale = 0.78 + (z + 1) * 0.21 // 0.78x -> 1.20x
        const rotY = -Math.sin(angle) * 22
        const rotX = Math.cos(angle * 0.9) * 7
        const rotZ = Math.cos(angle) * 8 + item.tilt
        const opacity = 0.8 + (z + 1) * 0.1 // 0.80 -> 1.0

        el.style.transform = `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) scale(${scale.toFixed(3)}) rotateY(${rotY.toFixed(1)}deg) rotateX(${rotX.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg)`
        el.style.opacity = opacity.toFixed(2)
        el.style.zIndex = z > 0 ? '12' : '4'
      })

      if (!reduced) {
        rafId = requestAnimationFrame(renderFrame)
      }
    }

    const onMotionChange = () => {
      reduced = motionQuery.matches
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(renderFrame)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    motionQuery.addEventListener('change', onMotionChange)
    rafId = requestAnimationFrame(renderFrame)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', onPointerMove)
      motionQuery.removeEventListener('change', onMotionChange)
    }
  }, [])

  return (
    <div className="auth-float-stage" aria-hidden="true">
      {/* Crisp, atmospheric Obsidian-Gold-Emerald architectural studio background */}
      <img src="/auth-gallery/auth-bg.jpg" alt="" className="auth-float-bg" />
      <div className="auth-float-vignette" />

      {/* 13 orbiting crystal-clear BriefReady project visual cards */}
      {ORBIT_PHOTOS.map((item, idx) => (
        <div
          key={item.id}
          ref={el => {
            cardRefs.current[idx] = el
          }}
          className="auth-float-card-wrap"
        >
          <div className={`auth-float-card accent-${item.accent}`}>
            <img src={item.src} alt="" loading="eager" />
            <span className="auth-float-caption">{item.label}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
