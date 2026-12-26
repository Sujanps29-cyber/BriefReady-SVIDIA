import ParticleFieldBackdrop from './ParticleFieldBackdrop'

export default function WorkspaceBackdrop({ stage = 0 }) {
  return (
    <>
      {/* Subtle low-intensity ambient particles preserve atmosphere without interfering with foreground text */}
      <ParticleFieldBackdrop intensity={0.28} fixedStage={stage} />
      <div className="kw-backdrop" aria-hidden="true">
        <div className="kw-scrim" />
        <div className="kw-grid" />
      </div>
    </>
  )
}
