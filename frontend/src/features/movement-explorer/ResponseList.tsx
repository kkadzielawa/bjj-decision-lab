export type ResponseOption = {
  id: string
  description: string
  executionNotes: string
  technique: { name: string; category: string }
  reaction: { id: string; name: string } | null
  prerequisites: { id: string; name: string }[]
  destination: { name: string }
}

type Props = {
  transitions: ResponseOption[]
  reactionId: string | null
  onChoose: (transitionId: string) => void
}

export function ResponseList({ transitions, reactionId, onChoose }: Props) {
  const visible = transitions.filter((transition) => !reactionId || transition.reaction?.id === reactionId)
  if (visible.length === 0) {
    return <div className="empty">{reactionId ? 'No documented transition matches this reaction.' : 'No outgoing transitions are documented for this state.'}</div>
  }
  return visible.map((transition) => (
    <button
      className="option-card"
      key={transition.id}
      onClick={() => onChoose(transition.id)}
    >
      <div className="option-top">
        <strong>{transition.technique.name}</strong>
        <span className="category-tag">{transition.technique.category.replaceAll('_', ' ')}</span>
      </div>
      <p>{transition.description || transition.executionNotes}</p>
      {transition.reaction && <div className="helper">RESPONSE TO · {transition.reaction.name}</div>}
      {transition.prerequisites.length > 0 && (
        <div className="helper">REQUIRES · {transition.prerequisites.map((item) => item.name).join(', ')}</div>
      )}
      <div className="go">NEXT STATE&nbsp; ↗ &nbsp;{transition.destination.name}</div>
    </button>
  ))
}
