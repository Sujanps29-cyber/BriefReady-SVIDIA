import ParticleFieldBackdrop from './ParticleFieldBackdrop'

export default function WorkspaceBackdrop({ stage = 0 }) {
  return (
    <>
      <ParticleFieldBackdrop intensity={0.68} fixedStage={stage} />
      <div className="kw-backdrop" aria-hidden="true">
        <div className="kw-grid" />
      </div>
    </>
  )
}
