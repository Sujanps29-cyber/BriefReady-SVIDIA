import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'

const INPUT_NODES = [
  { id: 'clauses', label: 'Raw Clauses', pos: [-3.45, 1.42, 0.15] },
  { id: 'lexicon', label: '168+ Lexicon', pos: [-3.45, 0.7, -0.22] },
  { id: 'dates', label: 'Dates & Budget', pos: [-3.45, 0, 0.24] },
  { id: 'owners', label: 'Ownership', pos: [-3.45, -0.7, -0.2] },
  { id: 'dod', label: 'Done Criteria', pos: [-3.45, -1.42, 0.15] },
]

const INDEXER_POS = [-1.25, 0, 0]
const VERIFIER_POS = [1.25, 0, 0]
const BRIEF_OUT_POS = [3.35, 0.85, 0]
const Q_OUT_POS = [3.35, -0.85, 0]

/**
 * Pure WebGL CanvasTexture Sprite label — renders crisp vector-styled badges
 * directly inside Three.js with zero React DOM portals (prevents unmount races).
 */
function WebGLLabel({ title, subtitle, position, accent = '#38bdf8', active = false, scale = 1.0, onClick }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = subtitle ? 136 : 92
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = active ? 'rgba(18, 22, 34, 0.96)' : 'rgba(10, 11, 17, 0.88)'
      ctx.strokeStyle = active ? accent : 'rgba(255, 255, 255, 0.22)'
      ctx.lineWidth = active ? 5 : 3
      const r = 18
      ctx.beginPath()
      ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, r)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = '#f5f5f7'
      ctx.font = '700 32px Inter, system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(title, canvas.width / 2, subtitle ? 48 : canvas.height / 2)

      if (subtitle) {
        ctx.fillStyle = active ? accent : '#a1a1b0'
        ctx.font = '600 24px monospace'
        ctx.fillText(subtitle, canvas.width / 2, 95)
      }
    }
    const tex = new THREE.CanvasTexture(canvas)
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    return tex
  }, [title, subtitle, accent, active])

  useEffect(() => {
    return () => texture.dispose()
  }, [texture])

  const spriteScale = subtitle ? [1.95 * scale, 0.52 * scale, 1] : [1.45 * scale, 0.26 * scale, 1]

  return (
    <sprite position={position} scale={spriteScale} onClick={onClick}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
}

function DataPulse({ start, end, speed = 0.55, offset = 0, color = '#38bdf8' }) {
  const ref = useRef()
  const curve = useMemo(() => {
    const mid = [
      (start[0] + end[0]) / 2,
      (start[1] + end[1]) / 2 + 0.12,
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
      <sphereGeometry args={[0.048, 20, 20]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.6} roughness={0.2} />
    </mesh>
  )
}

function ClauseIndexerCore({ active, onSelect }) {
  const groupRef = useRef()
  const ringRef = useRef()

  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.24
    if (ringRef.current) ringRef.current.rotation.z -= delta * 0.18
  })

  return (
    <group position={INDEXER_POS}>
      <group ref={groupRef} onClick={onSelect}>
        <mesh rotation={[0.45, 0.18, 0.25]}>
          <cylinderGeometry args={[0.78, 0.78, 0.032, 64]} />
          <meshPhysicalMaterial
            color="#181b22"
            metalness={0.85}
            roughness={0.22}
            clearcoat={0.8}
            transparent
            opacity={0.78}
          />
        </mesh>
        <mesh ref={ringRef} rotation={[0.45, 0.18, 0.25]}>
          <torusGeometry args={[0.8, 0.016, 20, 120]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={active ? 1.2 : 0.6}
            metalness={0.85}
            roughness={0.18}
          />
        </mesh>
        <mesh>
          <icosahedronGeometry args={[0.35, 3]} />
          <meshPhysicalMaterial
            color="#38bdf8"
            emissive="#0c4a6e"
            emissiveIntensity={active ? 0.95 : 0.5}
            metalness={0.78}
            roughness={0.15}
            clearcoat={1}
          />
        </mesh>
      </group>
      <WebGLLabel
        position={[0, -1.24, 0]}
        title="Pass 1 · Offset & Lexicon"
        subtitle="Clause index [start:end]"
        accent="#38bdf8"
        active={active}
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
      [0, 0.64, 0],
      [-0.55, 0.25, 0.34],
      [0.55, 0.25, 0.34],
      [-0.5, -0.32, -0.32],
      [0.5, -0.32, -0.32],
      [0, -0.6, 0.28],
    ],
    [],
  )

  useFrame((_, delta) => {
    if (coreRef.current) coreRef.current.rotation.y += delta * 0.18
    if (ringRef.current) ringRef.current.rotation.z += delta * 0.16
  })

  return (
    <group position={VERIFIER_POS}>
      <group ref={coreRef} onClick={onSelect}>
        <mesh>
          <octahedronGeometry args={[0.38, 2]} />
          <meshPhysicalMaterial
            color="#d4a853"
            emissive="#785819"
            emissiveIntensity={active ? 0.95 : 0.5}
            metalness={0.85}
            roughness={0.18}
            clearcoat={0.9}
          />
        </mesh>
        <mesh ref={ringRef} rotation={[Math.PI / 3, 0.2, 0]}>
          <torusGeometry args={[0.8, 0.016, 20, 120]} />
          <meshStandardMaterial color="#d4a853" metalness={0.9} roughness={0.2} />
        </mesh>
        {axisSatellites.map((pos, idx) => (
          <group key={idx}>
            <mesh position={pos}>
              <icosahedronGeometry args={[0.13, 1]} />
              <meshPhysicalMaterial
                color="#e4e4e7"
                emissive="#10b981"
                emissiveIntensity={0.3}
                metalness={0.75}
                roughness={0.22}
              />
            </mesh>
            <Line points={[[0, 0, 0], pos]} color="rgba(212, 168, 83, 0.45)" lineWidth={1.2} />
          </group>
        ))}
      </group>
      <WebGLLabel
        position={[0, -1.24, 0]}
        title="Pass 2 · Verifier Gate"
        subtitle={`${verifiedCount} anchored spans · 0 drift`}
        accent="#d4a853"
        active={active}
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

  return (
    <>
      <color attach="background" args={['#090a0f']} />
      <fog attach="fog" args={['#090a0f', 9, 20]} />

      <ambientLight intensity={0.48} />
      <directionalLight position={[6, 7, 6]} intensity={1.8} color="#f5f5f7" />
      <pointLight position={[-4, 2.5, 4]} intensity={1.2} color="#38bdf8" />
      <pointLight position={[3.5, -2.5, 3]} intensity={1.1} color="#d4a853" />

      <gridHelper args={[18, 22, '#272a36', '#14161f']} position={[0, -2.15, 0]} />

      {INPUT_NODES.map((node, i) => (
        <group key={node.id}>
          <mesh position={node.pos} onClick={() => onSelectStage('inputs')}>
            <sphereGeometry args={[0.16, 28, 28]} />
            <meshPhysicalMaterial
              color={selectedStage === 'inputs' ? '#38bdf8' : '#d4d4d8'}
              emissive="#1e293b"
              metalness={0.65}
              roughness={0.22}
            />
          </mesh>
          <Line
            points={[node.pos, INDEXER_POS]}
            color={selectedStage === 'inputs' ? '#38bdf8' : 'rgba(255,255,255,0.16)'}
            lineWidth={1.1}
          />
          <DataPulse start={node.pos} end={INDEXER_POS} speed={0.42 + i * 0.04} offset={i * 0.18} color="#38bdf8" />
          <WebGLLabel
            position={[node.pos[0], node.pos[1] - 0.34, node.pos[2]]}
            title={node.label}
            scale={0.78}
            active={selectedStage === 'inputs'}
            onClick={() => onSelectStage('inputs')}
          />
        </group>
      ))}

      <ClauseIndexerCore active={selectedStage === 'indexer'} onSelect={() => onSelectStage('indexer')} />

      <Line
        points={[INDEXER_POS, VERIFIER_POS]}
        color={selectedStage === 'verifier' ? accent : 'rgba(255,255,255,0.24)'}
        lineWidth={1.5}
      />
      <DataPulse start={INDEXER_POS} end={VERIFIER_POS} speed={0.65} offset={0.1} color="#38bdf8" />
      <DataPulse start={INDEXER_POS} end={VERIFIER_POS} speed={0.65} offset={0.6} color={accent} />

      <VerifierGateCore
        active={selectedStage === 'verifier'}
        onSelect={() => onSelectStage('verifier')}
        verifiedCount={verifiedCount}
      />

      <Line points={[VERIFIER_POS, BRIEF_OUT_POS]} color="#10b981" lineWidth={1.4} />
      <DataPulse start={VERIFIER_POS} end={BRIEF_OUT_POS} speed={0.62} offset={0.2} color="#10b981" />

      <group position={BRIEF_OUT_POS}>
        <mesh onClick={() => onSelectStage('brief')}>
          <sphereGeometry args={[0.3, 32, 32]} />
          <meshPhysicalMaterial
            color="#10b981"
            emissive="#065f46"
            emissiveIntensity={selectedStage === 'brief' ? 1.1 : 0.6}
            metalness={0.55}
            roughness={0.18}
          />
        </mesh>
        <WebGLLabel
          position={[0, -0.62, 0]}
          title="Verified Brief & List"
          subtitle="Confirmed + [To be confirmed]"
          accent="#10b981"
          active={selectedStage === 'brief'}
          scale={0.94}
          onClick={() => onSelectStage('brief')}
        />
      </group>

      <Line points={[VERIFIER_POS, Q_OUT_POS]} color={accent} lineWidth={1.4} />
      <DataPulse start={VERIFIER_POS} end={Q_OUT_POS} speed={0.6} offset={0.45} color={accent} />

      <group position={Q_OUT_POS}>
        <mesh onClick={() => onSelectStage('questions')}>
          <octahedronGeometry args={[0.28, 1]} />
          <meshPhysicalMaterial
            color={accent}
            emissive="#785819"
            emissiveIntensity={selectedStage === 'questions' ? 1.1 : 0.6}
            metalness={0.78}
            roughness={0.18}
          />
        </mesh>
        <WebGLLabel
          position={[0, -0.62, 0]}
          title={`Clarity ${clarity}% · ${qCount} Qs`}
          subtitle="P0 / P1 / P2 Copy-Ready"
          accent={accent}
          active={selectedStage === 'questions'}
          scale={0.94}
          onClick={() => onSelectStage('questions')}
        />
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={4.8}
        maxDistance={12.5}
        maxPolarAngle={Math.PI * 0.56}
        minPolarAngle={Math.PI * 0.22}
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
      groupRef.current.rotation.y += delta * 0.08
    }
  })

  const nodes3d = useMemo(() => {
    const out = []
    const count = Math.max(items.length, 1)
    items.forEach((item, idx) => {
      const angle = (idx / count) * Math.PI * 2
      const fx = Math.cos(angle) * 2.4
      const fz = Math.sin(angle) * 2.4
      const fy = (idx % 2 === 0 ? 0.25 : -0.25)
      const fPos = [fx, fy, fz]
      const sats = item.mandatory_dependencies.slice(0, 3).map((dep, sIdx) => {
        const subAngle = angle + (sIdx - 1) * 0.42
        return {
          id: `${item.id}-m-${sIdx}`,
          label: dep,
          kind: 'mandatory',
          parent: item.feature,
          quote: item.source_quote,
          pos: [Math.cos(subAngle) * 4.15, fy + (sIdx - 1) * 0.65, Math.sin(subAngle) * 4.15],
        }
      })
      out.push({ item, fPos, sats })
    })
    return out
  }, [items])

  return (
    <>
      <color attach="background" args={['#090a0f']} />
      <fog attach="fog" args={['#090a0f', 10, 22]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[6, 7, 6]} intensity={1.7} color="#f5f5f7" />
      <pointLight position={[0, 3, 2]} intensity={1.5} color="#38bdf8" />
      <pointLight position={[-4, -2, -3]} intensity={1.2} color="#f43f5e" />
      <gridHelper args={[18, 22, '#272a36', '#14161f']} position={[0, -2.35, 0]} />

      <group ref={groupRef}>
        <mesh onClick={() => onSelectDepNode(null)}>
          <icosahedronGeometry args={[0.72, 1]} />
          <meshPhysicalMaterial
            color="#d4a853"
            emissive="#785819"
            emissiveIntensity={0.8}
            metalness={0.75}
            roughness={0.18}
          />
        </mesh>
        <WebGLLabel
          position={[0, -1.12, 0]}
          title={domainLabel}
          subtitle={`${items.length} Feature Chains`}
          accent="#d4a853"
          active
          scale={0.95}
          onClick={() => onSelectDepNode(null)}
        />

        {nodes3d.map(({ item, fPos, sats }, idx) => (
          <group key={item.id}>
            <Line points={[[0, 0, 0], fPos]} color="#38bdf8" lineWidth={1.6} />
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
              <sphereGeometry args={[0.3, 28, 28]} />
              <meshPhysicalMaterial
                color="#38bdf8"
                emissive="#0369a1"
                emissiveIntensity={selectedDepNode?.label === item.feature ? 1.2 : 0.6}
                metalness={0.5}
                roughness={0.2}
              />
            </mesh>
            <WebGLLabel
              position={[fPos[0], fPos[1] - 0.5, fPos[2]]}
              title={item.feature.split('&')[0].trim()}
              subtitle={`"${item.source_quote}"`}
              accent="#38bdf8"
              scale={0.76}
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
                <Line points={[fPos, sat.pos]} color="rgba(244, 63, 94, 0.72)" lineWidth={1.1} />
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
                  <octahedronGeometry args={[0.17, 0]} />
                  <meshStandardMaterial
                    color="#fb7185"
                    emissive="#be123c"
                    emissiveIntensity={selectedDepNode?.label === sat.label ? 1.4 : 0.7}
                  />
                </mesh>
                <WebGLLabel
                  position={[sat.pos[0], sat.pos[1] - 0.34, sat.pos[2]]}
                  title={sat.label.slice(0, 22)}
                  accent="#fb7185"
                  scale={0.62}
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
            subtitle="Analyze Payments, Auth, Uploads, or Chat to visualize"
            accent="#10b981"
            scale={0.9}
          />
        )}
      </group>

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={4.8}
        maxDistance={13.5}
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
      dpr={[1, 2]}
      camera={{ position: [0, 1.25, 10.6], fov: 46 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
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
