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

function DependencyConstellationContents({ controlsRef, analysis, selectedDepNode, onSelectDepNode }) {
  const groupRef = useRef()
  const items = analysis?.dependency_radar?.items || []
  const domainLabel = analysis?.domain_assessment?.domain_label || 'Verified Brief'

  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.06
    }
  })

  const nodes3d = useMemo(() => {
    const out = []
    const count = Math.max(items.length, 1)
    items.forEach((item, idx) => {
      const angle = (idx / count) * Math.PI * 2
      const fx = Math.cos(angle) * 2.7
      const fz = Math.sin(angle) * 2.7
      const fy = idx % 2 === 0 ? 0.3 : -0.3
      const fPos = [fx, fy, fz]
      const sats = item.mandatory_dependencies.slice(0, 3).map((dep, sIdx) => {
        const subAngle = angle + (sIdx - 1) * 0.48
        const shortLabel = dep.length > 26 ? `${dep.split('&')[0].trim().slice(0, 24)}` : dep
        return {
          id: `${item.id}-m-${sIdx}`,
          label: dep,
          shortLabel,
          kind: 'mandatory',
          parent: item.feature,
          quote: item.source_quote,
          pos: [Math.cos(subAngle) * 5.0, fy + (sIdx - 1) * 1.05, Math.sin(subAngle) * 5.0],
        }
      })
      out.push({ item, fPos, sats })
    })
    return out
  }, [items])

  return (
    <>
      <color attach="background" args={['#080a10']} />
      <ambientLight intensity={0.68} />
      <directionalLight position={[6, 8, 6]} intensity={1.9} color="#ffffff" />
      <pointLight position={[0, 3.5, 2.5]} intensity={1.6} color="#38bdf8" />
      <pointLight position={[-4.5, -2, -3]} intensity={1.3} color="#f43f5e" />
      <gridHelper args={[20, 24, '#273043', '#131826']} position={[0, -2.55, 0]} />

      <group ref={groupRef}>
        <mesh onClick={() => onSelectDepNode(null)}>
          <icosahedronGeometry args={[0.78, 1]} />
          <meshPhysicalMaterial
            color="#d4a853"
            emissive="#785819"
            emissiveIntensity={0.85}
            metalness={0.78}
            roughness={0.16}
          />
        </mesh>
        <WebGLLabel
          position={[0, -1.25, 0]}
          title={domainLabel}
          subtitle={`${items.length} Feature Chains`}
          accent="#d4a853"
          active
          scale={0.96}
          onClick={() => onSelectDepNode(null)}
        />

        {nodes3d.map(({ item, fPos, sats }, idx) => (
          <group key={item.id}>
            <Line points={[[0, 0, 0], fPos]} color="#38bdf8" lineWidth={1.8} />
            <DataPulse start={[0, 0, 0]} end={fPos} speed={0.45} offset={idx * 0.2} color="#38bdf8" />
            <mesh
              position={fPos}
              onClick={() =>
                onSelectDepNode({
                  label: item.feature,
                  kind: 'Feature Node',
                  quote: item.source_quote,
                  detail: `Mandatory: ${item.mandatory_dependencies.join(', ')} | Missing: ${item.missing_decisions.join('; ')}`,
                })
              }
            >
              <sphereGeometry args={[0.32, 28, 28]} />
              <meshPhysicalMaterial
                color="#38bdf8"
                emissive="#0369a1"
                emissiveIntensity={selectedDepNode?.label === item.feature ? 1.3 : 0.7}
                metalness={0.5}
                roughness={0.2}
              />
            </mesh>
            <WebGLLabel
              position={[fPos[0], fPos[1] - 0.56, fPos[2]]}
              title={item.feature.split('&')[0].trim()}
              subtitle={`"${item.source_quote}"`}
              accent="#38bdf8"
              compact
              scale={0.82}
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

            {sats.map(sat => (
              <group key={sat.id}>
                <Line points={[fPos, sat.pos]} color="rgba(251, 113, 133, 0.8)" lineWidth={1.25} />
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
                  <octahedronGeometry args={[0.18, 0]} />
                  <meshStandardMaterial
                    color="#fb7185"
                    emissive="#be123c"
                    emissiveIntensity={selectedDepNode?.label === sat.label ? 1.45 : 0.78}
                  />
                </mesh>
                <WebGLLabel
                  position={[sat.pos[0], sat.pos[1] - 0.38, sat.pos[2]]}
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
          </group>
        ))}

        {items.length === 0 && (
          <WebGLLabel
            position={[0, 1.5, 0]}
            title="No Complex Hidden Dependencies"
            subtitle="Load FinTech or Bakery sample to orbit live infra"
            accent="#10b981"
            scale={0.96}
          />
        )}
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={5.0}
        maxDistance={15.0}
        maxPolarAngle={Math.PI * 0.58}
        minPolarAngle={Math.PI * 0.2}
      />
    </>
  )
}

const VerifierCoreScene = forwardRef(function VerifierCoreScene(
  { selectedStage, onSelectStage, analysis, sceneMode = 'pipeline', selectedDepNode, onSelectDepNode },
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
      camera={{ position: [0, 0.35, 11.4], fov: 40 }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false }}
    >
      {sceneMode === 'constellation' ? (
        <DependencyConstellationContents
          controlsRef={controlsRef}
          analysis={analysis}
          selectedDepNode={selectedDepNode}
          onSelectDepNode={onSelectDepNode}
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
