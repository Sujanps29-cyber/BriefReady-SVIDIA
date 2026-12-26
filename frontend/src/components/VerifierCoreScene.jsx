import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

const INPUT_NODES = [
  { id: 'clauses', label: 'Raw Clauses', sub: 'WhatsApp / Email', pos: [-4.2, 1.5, 0.1] },
  { id: 'lexicon', label: '168+ Lexicon', sub: 'Ambiguity Rules', pos: [-4.2, 0.75, -0.15] },
  { id: 'regional', label: '5 Regional Packs', sub: 'Hinglish · South/West', pos: [-4.2, 0, 0.18] },
  { id: 'owners', label: 'Dates & Budget', sub: 'Ownership Signals', pos: [-4.2, -0.75, -0.14] },
  { id: 'dod', label: 'Done Criteria', sub: 'Testable Gates', pos: [-4.2, -1.5, 0.1] },
]

const INDEXER_POS = [-1.45, 0.05, 0]
const VERIFIER_POS = [1.45, 0.05, 0]
const BRIEF_OUT_POS = [4.25, 1.15, 0]
const Q_OUT_POS = [4.25, -0.05, 0]
const REJECT_OUT_POS = [4.25, -1.35, 0]

/**
 * Ultra-sharp 1024px WebGL CanvasTexture Sprite label — zero DOM portals (React 19 safe)
 * and crystal-clear crisp typography even on wide screens and HiDPI displays.
 */
function WebGLLabel({
  title,
  subtitle,
  position,
  accent = '#38bdf8',
  active = false,
  scale = 1.0,
  compact = false,
  onClick,
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = compact ? 768 : 1024
    canvas.height = subtitle ? 236 : 148
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = active ? 'rgba(13, 18, 30, 0.98)' : 'rgba(8, 10, 16, 0.95)'
      ctx.strokeStyle = active ? accent : 'rgba(255, 255, 255, 0.34)'
      ctx.lineWidth = active ? 8 : 5
      const pad = 12
      ctx.beginPath()
      ctx.roundRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2, 28)
      ctx.fill()
      ctx.stroke()

      // Left accent bar for instant visual hierarchy
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(pad + 10, pad + 26, 12, canvas.height - pad * 2 - 52, 6)
      ctx.fill()

      ctx.fillStyle = '#FFFFFF'
      ctx.font = compact
        ? '700 44px "Plus Jakarta Sans", Inter, system-ui, sans-serif'
        : '800 50px "Plus Jakarta Sans", Inter, system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, canvas.width / 2 + 8, subtitle ? 86 : canvas.height / 2, canvas.width - 78)

      if (subtitle) {
        ctx.fillStyle = active ? accent : '#CBD5E1'
        ctx.font = compact
          ? '600 31px "JetBrains Mono", monospace'
          : '600 34px "JetBrains Mono", monospace'
        ctx.fillText(subtitle, canvas.width / 2 + 8, 162, canvas.width - 78)
      }
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.anisotropy = 8
    tex.needsUpdate = true
    return tex
  }, [title, subtitle, accent, active, compact])

  useEffect(() => {
    return () => texture.dispose()
  }, [texture])

  const spriteScale = compact
    ? subtitle
      ? [2.02 * scale, 0.62 * scale, 1]
      : [1.85 * scale, 0.36 * scale, 1]
    : subtitle
      ? [2.38 * scale, 0.56 * scale, 1]
      : [1.95 * scale, 0.34 * scale, 1]

  return (
    <sprite position={position} scale={spriteScale} onClick={onClick} renderOrder={20}>
      <spriteMaterial map={texture} transparent depthTest={false} toneMapped={false} />
    </sprite>
  )
}

function DataPulse({ start, end, speed = 0.52, offset = 0, color = '#38bdf8' }) {
  const ref = useRef()
  const curve = useMemo(() => {
    const mid = [
      (start[0] + end[0]) / 2,
      (start[1] + end[1]) / 2 + 0.14,
      (start[2] + end[2]) / 2,
    ]
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(...start),
      new THREE.Vector3(...mid),
      new THREE.Vector3(...end),
    ])
  }, [start, end])

  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = (clock.getElapsedTime() * speed + offset) % 1
    ref.current.position.copy(curve.getPointAt(t))
  })

  return (
    <mesh ref={ref}>
      <sphereGeometry args={[0.058, 20, 20]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.75} roughness={0.18} />
    </mesh>
  )
}

function ClauseIndexerCore({ active, onSelect, regionalCount }) {
  const groupRef = useRef()
  const ringRef = useRef()

  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.24
    if (ringRef.current) ringRef.current.rotation.z -= delta * 0.2
  })

  return (
    <group position={INDEXER_POS}>
      <group ref={groupRef} onClick={onSelect}>
        <mesh rotation={[0.45, 0.18, 0.25]}>
          <cylinderGeometry args={[0.88, 0.88, 0.036, 64]} />
          <meshPhysicalMaterial
            color="#111827"
            metalness={0.85}
            roughness={0.22}
            clearcoat={0.8}
            transparent
            opacity={0.82}
          />
        </mesh>
        <mesh ref={ringRef} rotation={[0.45, 0.18, 0.25]}>
          <torusGeometry args={[0.92, 0.022, 20, 120]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={active ? 1.4 : 0.75}
            metalness={0.85}
            roughness={0.18}
          />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.42, 3]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0c4a6e"
            emissiveIntensity={active ? 1.05 : 0.6}
            metalness={0.78}
            roughness={0.14}
            clearcoat={1}
          />
        </mesh>
      </group>
      <WebGLLabel
        position={[0, -1.32, 0.2]}
        title="Pass 1 · Offset & NLP"
        subtitle={`${regionalCount} regional · [start:end]`}
        accent="#38bdf8"
        active={active}
        scale={0.96}
        onClick={onSelect}
      />
    </group>
  )
}

function VerifierGateCore({ active, onSelect, verifiedCount }) {
  const coreRef = useRef()
  const ringRef = useRef()

  const axisSatellites = useMemo(
    () => [
      [0, 0.72, 0],
      [-0.62, 0.28, 0.36],
      [0.62, 0.28, 0.36],
      [-0.56, -0.36, -0.34],
      [0.56, -0.36, -0.34],
      [0, -0.68, 0.32],
    ],
    [],
  )

  useFrame((_, delta) => {
    if (coreRef.current) coreRef.current.rotation.y += delta * 0.2
    if (ringRef.current) ringRef.current.rotation.z += delta * 0.18
  })

  return (
    <group position={VERIFIER_POS}>
      <group ref={coreRef} onClick={onSelect}>
        <mesh>
          <octahedronGeometry args={[0.46, 2]} />
          <meshPhysicalMaterial
            color="#d4a853"
            emissive="#785819"
            emissiveIntensity={active ? 1.1 : 0.65}
            metalness={0.86}
            roughness={0.16}
            clearcoat={0.95}
          />
        </mesh>
        <mesh ref={ringRef} rotation={[Math.PI / 3, 0.2, 0]}>
          <torusGeometry args={[0.92, 0.022, 20, 120]} />
          <meshStandardMaterial color="#f5c96b" emissive="#d4a853" emissiveIntensity={active ? 1.0 : 0.4} metalness={0.9} roughness={0.18} />
        </mesh>
        {axisSatellites.map((pos, idx) => (
          <group key={idx}>
            <mesh position={pos}>
              <icosahedronGeometry args={[0.145, 1]} />
              <meshPhysicalMaterial
                color="#ecfdf5"
                emissive="#10b981"
                emissiveIntensity={0.45}
                metalness={0.75}
                roughness={0.2}
              />
            </mesh>
            <Line points={[[0, 0, 0], pos]} color="rgba(212, 168, 83, 0.55)" lineWidth={1.4} />
          </group>
        ))}
      </group>
      <WebGLLabel
        position={[0, -1.32, 0.2]}
        title="Pass 2 · Verifier Gate"
        subtitle={`${verifiedCount} anchored · 0 hallucinations`}
        accent="#d4a853"
        active={active}
        scale={0.98}
        onClick={onSelect}
      />
    </group>
  )
}

function SceneContents({ selectedStage, onSelectStage, controlsRef, analysis }) {
  const accent = '#d4a853'
  const clarity = analysis?.clarity_score ?? 32
  const verifiedCount = analysis?.quote_spans?.length ?? 3
  const qCount = analysis?.client_questions?.length ?? 5
  const regionalCount = analysis?.hinglish_matches?.length ?? 0

  return (
    <>
      <color attach="background" args={['#080a10']} />

      <ambientLight intensity={0.62} />
      <directionalLight position={[6, 8, 6]} intensity={2.0} color="#ffffff" />
      <pointLight position={[-4.5, 2.5, 4]} intensity={1.5} color="#38bdf8" />
      <pointLight position={[3.5, -2.5, 3]} intensity={1.35} color="#d4a853" />
      <pointLight position={[4.5, -1.5, 2]} intensity={0.9} color="#fb7185" />

      <gridHelper args={[20, 24, '#273043', '#131826']} position={[0, -2.35, 0]} />

      {/* STAGE 1: INPUT NODES */}
      {INPUT_NODES.map((node, i) => (
        <group key={node.id}>
          <mesh position={node.pos} onClick={() => onSelectStage('inputs')}>
            <sphereGeometry args={[0.17, 28, 28]} />
            <meshPhysicalMaterial
              color={selectedStage === 'inputs' ? '#38bdf8' : '#e2e8f0'}
              emissive={selectedStage === 'inputs' ? '#0284c7' : '#1e293b'}
              emissiveIntensity={selectedStage === 'inputs' ? 0.9 : 0.35}
              metalness={0.65}
              roughness={0.2}
            />
          </mesh>
          <Line
            points={[node.pos, INDEXER_POS]}
            color={selectedStage === 'inputs' ? '#38bdf8' : 'rgba(148, 163, 184, 0.34)'}
            lineWidth={selectedStage === 'inputs' ? 2.0 : 1.25}
          />
          <DataPulse start={node.pos} end={INDEXER_POS} speed={0.42 + i * 0.04} offset={i * 0.18} color="#38bdf8" />
          <WebGLLabel
            position={[node.pos[0] - 1.28, node.pos[1], node.pos[2] + 0.15]}
            title={node.label}
            subtitle={node.sub}
            compact
            scale={0.84}
            accent="#38bdf8"
            active={selectedStage === 'inputs'}
            onClick={() => onSelectStage('inputs')}
          />
        </group>
      ))}

      {/* STAGE 2: PASS 1 */}
      <ClauseIndexerCore
        active={selectedStage === 'indexer'}
        onSelect={() => onSelectStage('indexer')}
        regionalCount={regionalCount}
      />

      {/* STAGE 2 -> 3 */}
      <Line
        points={[INDEXER_POS, VERIFIER_POS]}
        color={selectedStage === 'verifier' ? '#f5c96b' : 'rgba(212, 168, 83, 0.55)'}
        lineWidth={2.2}
      />
      <DataPulse start={INDEXER_POS} end={VERIFIER_POS} speed={0.62} offset={0.05} color="#38bdf8" />
      <DataPulse start={INDEXER_POS} end={VERIFIER_POS} speed={0.62} offset={0.55} color={accent} />

      {/* STAGE 3: PASS 2 GATE */}
      <VerifierGateCore
        active={selectedStage === 'verifier'}
        onSelect={() => onSelectStage('verifier')}
        verifiedCount={verifiedCount}
      />

      {/* STAGE 4A: VERIFIED BRIEF */}
      <Line points={[VERIFIER_POS, BRIEF_OUT_POS]} color="#10b981" lineWidth={2.0} />
      <DataPulse start={VERIFIER_POS} end={BRIEF_OUT_POS} speed={0.58} offset={0.2} color="#10b981" />
      <group position={BRIEF_OUT_POS}>
        <mesh onClick={() => onSelectStage('brief')}>
          <sphereGeometry args={[0.31, 32, 32]} />
          <meshPhysicalMaterial
            color="#10b981"
            emissive="#047857"
            emissiveIntensity={selectedStage === 'brief' ? 1.3 : 0.72}
            metalness={0.5}
            roughness={0.16}
          />
        </mesh>
        <WebGLLabel
          position={[1.38, 0, 0.15]}
          title="Verified Brief"
          subtitle="Confirmed + Handover"
          accent="#10b981"
          active={selectedStage === 'brief'}
          compact
          scale={0.94}
          onClick={() => onSelectStage('brief')}
        />
      </group>

      {/* STAGE 4B: CLIENT QUESTIONS & CLARITY */}
      <Line points={[VERIFIER_POS, Q_OUT_POS]} color={accent} lineWidth={2.0} />
      <DataPulse start={VERIFIER_POS} end={Q_OUT_POS} speed={0.55} offset={0.45} color={accent} />
      <group position={Q_OUT_POS}>
        <mesh onClick={() => onSelectStage('questions')}>
          <octahedronGeometry args={[0.29, 1]} />
          <meshPhysicalMaterial
            color={accent}
            emissive="#92400e"
            emissiveIntensity={selectedStage === 'questions' ? 1.3 : 0.72}
            metalness={0.78}
            roughness={0.16}
          />
        </mesh>
        <WebGLLabel
          position={[1.38, 0, 0.15]}
          title={`Clarity ${clarity}% · ${qCount} Qs`}
          subtitle="P0 / P1 / Share Link"
          accent={accent}
          active={selectedStage === 'questions'}
          compact
          scale={0.94}
          onClick={() => onSelectStage('questions')}
        />
      </group>

      {/* STAGE 4C: REJECTED UNANCHORED CLAIMS */}
      <Line points={[VERIFIER_POS, REJECT_OUT_POS]} color="#f43f5e" lineWidth={1.8} dashed dashSize={0.2} gapSize={0.12} />
      <DataPulse start={VERIFIER_POS} end={REJECT_OUT_POS} speed={0.42} offset={0.75} color="#fb7185" />
      <group position={REJECT_OUT_POS}>
        <mesh onClick={() => onSelectStage('verifier')}>
          <boxGeometry args={[0.38, 0.38, 0.38]} />
          <meshPhysicalMaterial
            color="#fb7185"
            emissive="#be123c"
            emissiveIntensity={0.75}
            metalness={0.55}
            roughness={0.25}
          />
        </mesh>
        <WebGLLabel
          position={[1.38, 0, 0.15]}
          title="Unanchored Blocked"
          subtitle="Locked: To be confirmed"
          accent="#fb7185"
          active={selectedStage === 'verifier'}
          compact
          scale={0.94}
          onClick={() => onSelectStage('verifier')}
        />
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={5.2}
        maxDistance={15.0}
        maxPolarAngle={Math.PI * 0.58}
        minPolarAngle={Math.PI * 0.2}
      />
    </>
  )
}

function OrbitStarfield() {
  const ptsRef = useRef()
  const geometry = useMemo(() => {
    const count = 320
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const palette = [
      new THREE.Color('#d4a853'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#10b981'),
      new THREE.Color('#e2e8f0'),
    ]
    for (let i = 0; i < count; i += 1) {
      const r = 7.2 + Math.random() * 7.5
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.65
      positions[i * 3 + 2] = r * Math.cos(phi)
      const c = palette[i % palette.length]
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])

  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame((_, delta) => {
    if (ptsRef.current) ptsRef.current.rotation.y += delta * 0.025
  })

  return (
    <points ref={ptsRef} geometry={geometry}>
      <pointsMaterial size={0.075} vertexColors transparent opacity={0.78} depthWrite={false} />
    </points>
  )
}

function DependencyConstellationContents({
  controlsRef,
  analysis,
  selectedDepNode,
  onSelectDepNode,
  autoRotate = true,
}) {
  const groupRef = useRef()
  const gyroARef = useRef()
  const gyroBRef = useRef()
  const items = analysis?.dependency_radar?.items || []
  const axes = analysis?.axis_breakdown || []
  const domainLabel = analysis?.domain_assessment?.domain_label || 'Verified Brief'
  const clarity = analysis?.clarity_score ?? 0
  const readiness = analysis?.readiness_report?.overall_score ?? clarity
  const isDepMode = items.length > 0

  useFrame((_, delta) => {
    if (gyroARef.current) gyroARef.current.rotation.z += delta * 0.35
    if (gyroBRef.current) {
      gyroBRef.current.rotation.x += delta * 0.22
      gyroBRef.current.rotation.y -= delta * 0.28
    }
    if (groupRef.current && autoRotate) {
      groupRef.current.rotation.y += delta * 0.09
    }
  })

  const nodes3d = useMemo(() => {
    if (!isDepMode) return []
    const out = []
    const count = Math.max(items.length, 1)
    items.forEach((item, idx) => {
      const angle = (idx / count) * Math.PI * 2
      const fx = Math.cos(angle) * 3.0
      const fz = Math.sin(angle) * 3.0
      const fy = Math.sin(angle * 2) * 0.72
      const fPos = [fx, fy, fz]
      const sats = item.mandatory_dependencies.slice(0, 3).map((dep, sIdx) => {
        const subAngle = angle + (sIdx - 1) * 0.45
        const shortLabel = dep.length > 26 ? `${dep.split('&')[0].trim().slice(0, 23)}` : dep
        return {
          id: `${item.id}-m-${sIdx}`,
          label: dep,
          shortLabel,
          kind: 'mandatory',
          parent: item.feature,
          quote: item.source_quote,
          pos: [Math.cos(subAngle) * 5.2, fy + (sIdx - 1) * 1.15, Math.sin(subAngle) * 5.2],
        }
      })
      const optSats = item.optional_recommendations.slice(0, 1).map((opt, oIdx) => {
        const optAngle = angle + 0.22
        return {
          id: `${item.id}-o-${oIdx}`,
          label: opt,
          shortLabel: opt.length > 24 ? `${opt.slice(0, 22)}…` : opt,
          kind: 'optional',
          parent: item.feature,
          quote: item.source_quote,
          pos: [Math.cos(optAngle) * 4.45, fy + 1.65, Math.sin(optAngle) * 4.45],
        }
      })
      out.push({ item, fPos, sats, optSats })
    })
    return out
  }, [items, isDepMode])

  const axisNodes3d = useMemo(() => {
    if (isDepMode) return []
    const fallback = axes.length
      ? axes
      : [
          { axis: 'deliverables', label: 'Deliverables', score: 0, max_score: 20, status: 'missing', reason: 'Pending confirmation.' },
          { axis: 'features', label: 'Core Features', score: 0, max_score: 20, status: 'missing', reason: 'Pending confirmation.' },
          { axis: 'timeline', label: 'Timeline', score: 0, max_score: 20, status: 'missing', reason: 'Pending confirmation.' },
          { axis: 'ownership', label: 'Ownership', score: 0, max_score: 15, status: 'missing', reason: 'Pending confirmation.' },
          { axis: 'constraints', label: 'Constraints', score: 0, max_score: 15, status: 'missing', reason: 'Pending confirmation.' },
          { axis: 'definition_of_done', label: 'Done Criteria', score: 0, max_score: 10, status: 'missing', reason: 'Pending confirmation.' },
        ]
    return fallback.map((ax, idx) => {
      const angle = (idx / fallback.length) * Math.PI * 2
      const color =
        ax.status === 'confirmed' ? '#10b981' : ax.status === 'unclear' ? '#d4a853' : '#fb7185'
      const emissive =
        ax.status === 'confirmed' ? '#047857' : ax.status === 'unclear' ? '#92400e' : '#be123c'
      const short = ax.label.split('&')[0].trim()
      return {
        ax,
        short,
        color,
        emissive,
        pos: [
          Math.cos(angle) * 3.85,
          Math.sin(angle * 2) * 0.95,
          Math.sin(angle) * 3.85,
        ],
        outerPos: [
          Math.cos(angle + 0.12) * 5.2,
          Math.sin(angle * 2) * 0.95 + (idx % 2 === 0 ? 0.9 : -0.9),
          Math.sin(angle + 0.12) * 5.2,
        ],
      }
    })
  }, [axes, isDepMode])

  return (
    <>
      <color attach="background" args={['#07090f']} />
      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 9, 7]} intensity={2.0} color="#ffffff" />
      <pointLight position={[0, 4, 3]} intensity={1.7} color="#38bdf8" />
      <pointLight position={[-5, -2.5, -4]} intensity={1.4} color="#d4a853" />
      <pointLight position={[4.5, -2, 3]} intensity={1.1} color="#10b981" />
      <OrbitStarfield />
      <gridHelper args={[24, 28, '#28344b', '#121826']} position={[0, -3.1, 0]} />

      <group ref={groupRef}>
        {/* Tilted Holographic Orbital Tracks */}
        <mesh rotation={[Math.PI / 2, 0.14, 0]}>
          <torusGeometry args={[3.0, 0.015, 16, 128]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} />
        </mesh>
        <mesh rotation={[Math.PI / 2, -0.18, 0.08]}>
          <torusGeometry args={[3.95, 0.014, 16, 128]} />
          <meshBasicMaterial color="#d4a853" transparent opacity={0.28} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0.06, -0.1]}>
          <torusGeometry args={[5.2, 0.013, 16, 128]} />
          <meshBasicMaterial color="#fb7185" transparent opacity={0.22} />
        </mesh>

        {/* Central Astrolabe Core (not a plain ball!) */}
        <group onClick={() => onSelectDepNode(null)}>
          <mesh>
            <icosahedronGeometry args={[0.72, 1]} />
            <meshPhysicalMaterial
              color="#d4a853"
              emissive="#92400e"
              emissiveIntensity={0.95}
              metalness={0.85}
              roughness={0.14}
              clearcoat={1}
            />
          </mesh>
          <mesh>
            <icosahedronGeometry args={[1.05, 1]} />
            <meshBasicMaterial color="#f5c96b" wireframe transparent opacity={0.24} />
          </mesh>
          <mesh ref={gyroARef} rotation={[Math.PI / 3.2, 0.3, 0]}>
            <torusGeometry args={[1.28, 0.024, 16, 120]} />
            <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.1} />
          </mesh>
          <mesh ref={gyroBRef} rotation={[-Math.PI / 4, 0.5, 0.2]}>
            <torusGeometry args={[1.52, 0.018, 16, 120]} />
            <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={0.9} />
          </mesh>
        </group>

        <WebGLLabel
          position={[0, -1.78, 0.2]}
          title={domainLabel}
          subtitle={isDepMode ? `${items.length} Deps · ${readiness}% Ready` : `6-Axis Orbit · ${readiness}% Ready`}
          accent="#d4a853"
          active
          scale={0.96}
          onClick={() => onSelectDepNode(null)}
        />

        {/* LIVE FEATURE -> DEPENDENCY CONSTELLATION */}
        {isDepMode &&
          nodes3d.map(({ item, fPos, sats, optSats }, idx) => (
            <group key={item.id}>
              <Line points={[[0, 0, 0], fPos]} color="#38bdf8" lineWidth={2.0} />
              <DataPulse start={[0, 0, 0]} end={fPos} speed={0.48} offset={idx * 0.2} color="#38bdf8" />
              <group position={fPos}>
                <mesh
                  onClick={() =>
                    onSelectDepNode({
                      label: item.feature,
                      kind: 'Feature Node',
                      quote: item.source_quote,
                      detail: `Mandatory: ${item.mandatory_dependencies.join(', ')} | Missing: ${item.missing_decisions.join('; ')}`,
                    })
                  }
                >
                  <sphereGeometry args={[0.34, 28, 28]} />
                  <meshPhysicalMaterial
                    color="#38bdf8"
                    emissive="#0369a1"
                    emissiveIntensity={selectedDepNode?.label === item.feature ? 1.4 : 0.78}
                    metalness={0.55}
                    roughness={0.18}
                  />
                </mesh>
                <mesh rotation={[Math.PI / 2.6, 0.3, 0]}>
                  <torusGeometry args={[0.48, 0.014, 12, 64]} />
                  <meshBasicMaterial color="#7dd3fc" transparent opacity={0.65} />
                </mesh>
              </group>
              <WebGLLabel
                position={[fPos[0], fPos[1] - 0.62, fPos[2]]}
                title={item.feature.split('&')[0].trim()}
                subtitle={`"${item.source_quote}"`}
                accent="#38bdf8"
                compact
                scale={0.8}
                active={selectedDepNode?.label === item.feature}
                onClick={() =>
                  onSelectDepNode({
                    label: item.feature,
                    kind: 'Feature Node',
                    quote: item.source_quote,
                    detail: `Mandatory: ${item.mandatory_dependencies.join(', ')} | Missing: ${item.missing_decisions.join('; ')}`,
                  })
                }
              />

              {sats.map((sat, sIdx) => (
                <group key={sat.id}>
                  <Line points={[fPos, sat.pos]} color="rgba(251, 113, 133, 0.85)" lineWidth={1.35} />
                  <DataPulse start={fPos} end={sat.pos} speed={0.42} offset={sIdx * 0.33} color="#fb7185" />
                  <mesh
                    position={sat.pos}
                    onClick={() =>
                      onSelectDepNode({
                        label: sat.label,
                        kind: 'Mandatory Infrastructure Dependency',
                        quote: sat.quote,
                        detail: `Required automatically by requested feature "${sat.parent}".`,
                      })
                    }
                  >
                    <octahedronGeometry args={[0.19, 0]} />
                    <meshStandardMaterial
                      color="#fb7185"
                      emissive="#be123c"
                      emissiveIntensity={selectedDepNode?.label === sat.label ? 1.5 : 0.82}
                    />
                  </mesh>
                  <WebGLLabel
                    position={[sat.pos[0], sat.pos[1] - 0.4, sat.pos[2]]}
                    title={sat.shortLabel}
                    accent="#fb7185"
                    compact
                    scale={0.74}
                    active={selectedDepNode?.label === sat.label}
                    onClick={() =>
                      onSelectDepNode({
                        label: sat.label,
                        kind: 'Mandatory Infrastructure Dependency',
                        quote: sat.quote,
                        detail: `Required automatically by requested feature "${sat.parent}".`,
                      })
                    }
                  />
                </group>
              ))}

              {optSats.map(opt => (
                <group key={opt.id}>
                  <Line points={[fPos, opt.pos]} color="#10b981" lineWidth={1.1} dashed dashSize={0.18} gapSize={0.12} />
                  <mesh
                    position={opt.pos}
                    onClick={() =>
                      onSelectDepNode({
                        label: opt.label,
                        kind: 'Optional Recommendation',
                        quote: opt.quote,
                        detail: `Suggested enhancement for "${opt.parent}" (confirm in v1 scope before quoting).`,
                      })
                    }
                  >
                    <dodecahedronGeometry args={[0.15, 0]} />
                    <meshStandardMaterial color="#10b981" emissive="#047857" emissiveIntensity={0.85} />
                  </mesh>
                  <WebGLLabel
                    position={[opt.pos[0], opt.pos[1] + 0.34, opt.pos[2]]}
                    title={opt.shortLabel}
                    accent="#10b981"
                    compact
                    scale={0.66}
                    active={selectedDepNode?.label === opt.label}
                    onClick={() =>
                      onSelectDepNode({
                        label: opt.label,
                        kind: 'Optional Recommendation',
                        quote: opt.quote,
                        detail: `Suggested enhancement for "${opt.parent}" (confirm in v1 scope before quoting).`,
                      })
                    }
                  />
                </group>
              ))}
            </group>
          ))}

        {/* LIVE 6-AXIS SCOPE ORBIT (WHEN BRIEF HAS 0 COMPLEX DEPENDENCIES — NEVER A LONELY BALL!) */}
        {!isDepMode &&
          axisNodes3d.map(({ ax, short, color, emissive, pos, outerPos }, idx) => (
            <group key={ax.axis}>
              <Line points={[[0, 0, 0], pos]} color={color} lineWidth={2.0} />
              <DataPulse start={[0, 0, 0]} end={pos} speed={0.44} offset={idx * 0.16} color={color} />
              <group position={pos}>
                <mesh
                  onClick={() =>
                    onSelectDepNode({
                      label: `${ax.label} (${ax.score}/${ax.max_score} pts)`,
                      kind: `Scope Axis · ${ax.status.toUpperCase()}`,
                      quote: ax.status === 'missing' ? null : `${ax.confirmed_count ?? 0} confirmed, ${ax.unclear_count ?? 0} unclear`,
                      detail: ax.reason,
                    })
                  }
                >
                  <octahedronGeometry args={[0.36, 1]} />
                  <meshPhysicalMaterial
                    color={color}
                    emissive={emissive}
                    emissiveIntensity={selectedDepNode?.label?.startsWith(ax.label) ? 1.45 : 0.85}
                    metalness={0.68}
                    roughness={0.18}
                  />
                </mesh>
                <mesh rotation={[Math.PI / 2.2, 0.25, 0]}>
                  <torusGeometry args={[0.52, 0.014, 12, 64]} />
                  <meshBasicMaterial color={color} transparent opacity={0.55} />
                </mesh>
              </group>
              <WebGLLabel
                position={[pos[0], pos[1] - 0.66, pos[2]]}
                title={short}
                subtitle={`${ax.score}/${ax.max_score} pts · ${ax.status.toUpperCase()}`}
                accent={color}
                compact
                scale={0.86}
                active={selectedDepNode?.label?.startsWith(ax.label)}
                onClick={() =>
                  onSelectDepNode({
                    label: `${ax.label} (${ax.score}/${ax.max_score} pts)`,
                    kind: `Scope Axis · ${ax.status.toUpperCase()}`,
                    quote: ax.status === 'missing' ? null : `${ax.confirmed_count ?? 0} confirmed, ${ax.unclear_count ?? 0} unclear`,
                    detail: ax.reason,
                  })
                }
              />
              {/* Outer telemetry beacon showing confirmed/unclear status */}
              <Line points={[pos, outerPos]} color={color} lineWidth={1.0} dashed dashSize={0.16} gapSize={0.12} />
              <mesh position={outerPos}>
                <icosahedronGeometry args={[0.13, 0]} />
                <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={0.9} />
              </mesh>
            </group>
          ))}
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        enableDamping
        dampingFactor={0.06}
        autoRotate={false}
        minDistance={4.8}
        maxDistance={16.5}
        maxPolarAngle={Math.PI * 0.78}
        minPolarAngle={0.14}
      />
    </>
  )
}

const VerifierCoreScene = forwardRef(function VerifierCoreScene(
  { selectedStage, onSelectStage, analysis, sceneMode = 'pipeline', selectedDepNode, onSelectDepNode, autoRotate = true },
  ref,
) {
  const controlsRef = useRef()

  useImperativeHandle(ref, () => ({
    resetCamera() {
      if (controlsRef.current) controlsRef.current.reset()
    },
  }))

  return (
    <Canvas
      dpr={[1.5, 2]}
      camera={{ position: sceneMode === 'constellation' ? [0, 2.8, 12.2] : [0, 0.35, 11.4], fov: 42 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
    >
      {sceneMode === 'constellation' ? (
        <DependencyConstellationContents
          controlsRef={controlsRef}
          analysis={analysis}
          selectedDepNode={selectedDepNode}
          onSelectDepNode={onSelectDepNode}
          autoRotate={autoRotate}
        />
      ) : (
        <SceneContents
          selectedStage={selectedStage}
          onSelectStage={onSelectStage}
          controlsRef={controlsRef}
          analysis={analysis}
        />
      )}
    </Canvas>
  )
})

export default VerifierCoreScene
