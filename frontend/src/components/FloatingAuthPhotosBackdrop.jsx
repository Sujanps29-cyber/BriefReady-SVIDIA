import { useEffect, useRef } from 'react'

/**
 * 14 razor-sharp WebP (720×450 Retina HiDPI, 8.7× smaller than raw PNG/JPG)
 * BriefReady visual cards orbiting smoothly in 3D depth with zero upscale blur.
 */
export const ORBIT_PHOTOS = [
  { id: 'blueprint', label: 'Architecture Blueprints', accent: 'ice', src: '/auth-gallery/blueprint-desk.webp', rxPct: 0.42, baseY: -0.28, bobY: 0.07, speed: 0.36, phase: 0.0, tilt: -3 },
  { id: 'messaging', label: 'Verified Approvals', accent: 'emerald', src: '/auth-gallery/verified-messaging.webp', rxPct: 0.44, baseY: 0.22, bobY: 0.08, speed: -0.32, phase: 1.0, tilt: 3 },
  { id: 'gantt', label: 'Milestone Timelines', accent: 'gold', src: '/auth-gallery/gantt-tablet.webp', rxPct: 0.38, baseY: -0.08, bobY: 0.09, speed: 0.34, phase: 2.0, tilt: -3 },
  { id: 'padlock', label: 'PBKDF2 & Verifier Lock', accent: 'emerald', src: '/auth-gallery/security-padlock.webp', rxPct: 0.44, baseY: 0.30, bobY: 0.06, speed: -0.31, phase: 3.1, tilt: 3 },
  { id: 'studio', label: '3-Pane Brief Studio', accent: 'ice', src: '/auth-gallery/studio-workspace.webp', rxPct: 0.45, baseY: -0.31, bobY: 0.07, speed: -0.35, phase: 4.0, tilt: -2 },
  { id: 'regional', label: '5 Regional NLP Packs', accent: 'gold', src: '/auth-gallery/regional-nlp.webp', rxPct: 0.39, baseY: 0.09, bobY: 0.09, speed: 0.38, phase: 4.9, tilt: 3 },
  { id: 'pipeline3d', label: '3D Verifier Pipeline', accent: 'gold', src: '/auth-gallery/pipeline-3d.webp', rxPct: 0.44, baseY: -0.17, bobY: 0.08, speed: -0.37, phase: 0.6, tilt: 3 },
  { id: 'orbit3d', label: '3D Dependency Orbit', accent: 'ice', src: '/auth-gallery/dependency-orbit.webp', rxPct: 0.41, baseY: 0.17, bobY: 0.09, speed: 0.34, phase: 1.7, tilt: -3 },
  { id: 'conflicts', label: 'Contradiction Radar', accent: 'crimson', src: '/auth-gallery/conflicts-radar.webp', rxPct: 0.39, baseY: -0.35, bobY: 0.06, speed: 0.30, phase: 2.7, tilt: 2 },
  { id: 'svggraph', label: 'Dependency Graph', accent: 'emerald', src: '/auth-gallery/svg-dep-graph.webp', rxPct: 0.45, baseY: 0.01, bobY: 0.10, speed: -0.33, phase: 3.7, tilt: -2 },
  { id: 'trace', label: 'Traceability Matrix', accent: 'ice', src: '/auth-gallery/traceability-matrix.webp', rxPct: 0.38, baseY: 0.34, bobY: 0.05, speed: 0.36, phase: 4.7, tilt: 3 },
  { id: 'intake', label: 'Jira / Linear / Notion', accent: 'gold', src: '/auth-gallery/intake-sync.webp', rxPct: 0.42, baseY: -0.11, bobY: 0.09, speed: -0.34, phase: 5.6, tilt: -2 },
  { id: 'signoff', label: 'Client Sign-Off Link', accent: 'emerald', src: '/auth-gallery/client-signoff.webp', rxPct: 0.40, baseY: 0.26, bobY: 0.07, speed: 0.31, phase: 1.3, tilt: 3 },
  { id: 'chatsync', label: 'Multi-Turn Sync', accent: 'ice', src: '/auth-gallery/clarification-sync.webp', rxPct: 0.37, baseY: -0.22, bobY: 0.09, speed: 0.29, phase: 0.3, tilt: -2 },
]

export const AUTH_GALLERY_URLS = [
  '/auth-gallery/auth-bg.webp',
  ...ORBIT_PHOTOS.map(item => item.src),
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
      pointerRef.current.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 28
      pointerRef.current.y = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 18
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
        const x = Math.round(Math.cos(angle) * (vw * item.rxPct) + px * 0.6)
        const z = Math.sin(angle) // -1 (far) -> +1 (near)
        const y = Math.round((item.baseY + Math.sin(angle * 1.3 + item.phase) * item.bobY) * vh + py * 0.45)

        // Never scale above 1.0 so rasterized bitmap layers stay 100% razor-sharp!
        const scale = 0.78 + (z + 1) * 0.11 // 0.78x -> 1.00x
        const rotY = -Math.sin(angle) * 10
        const rotX = Math.cos(angle * 0.9) * 3
        const rotZ = Math.cos(angle) * 4 + item.tilt
        const opacity = 0.9 + (z + 1) * 0.05 // 0.90 -> 1.00

        el.style.transform = `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), 0) scale(${scale.toFixed(3)}) rotateY(${rotY.toFixed(1)}deg) rotateX(${rotX.toFixed(1)}deg) rotateZ(${rotZ.toFixed(1)}deg)`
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
      {/* Ultra-fast 28 KB 1600×900 WebP Obsidian-Gold studio backdrop */}
      <img
        src="/auth-gallery/auth-bg.webp"
        alt=""
        className="auth-float-bg"
        decoding="async"
        fetchPriority="high"
      />
      <div className="auth-float-vignette" />

      {/* 14 orbiting razor-sharp 720×450 WebP BriefReady cards */}
      {ORBIT_PHOTOS.map((item, idx) => (
        <div
          key={item.id}
          ref={el => {
            cardRefs.current[idx] = el
          }}
          className="auth-float-card-wrap"
        >
          <div className={`auth-float-card accent-${item.accent}`}>
            <img
              src={item.src}
              alt=""
              width="272"
              height="170"
              loading="eager"
              decoding="async"
            />
            <span className="auth-float-caption">{item.label}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
