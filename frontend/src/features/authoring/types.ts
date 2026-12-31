import type { AuthoringEntityKind } from '../../graphql/schema-types'

export type EntityKindName =
  | 'POSITION'
  | 'STATE'
  | 'REACTION'
  | 'TECHNIQUE'
  | 'TRANSITION'
  | 'PREREQUISITE'
  | 'CONCEPT'
  | 'MEDIA'
  | 'SOURCE'

export const entityKinds: EntityKindName[] = [
  'POSITION', 'STATE', 'REACTION', 'TECHNIQUE', 'TRANSITION',
  'PREREQUISITE', 'CONCEPT', 'MEDIA', 'SOURCE',
]

export const kindEnum = (kind: EntityKindName): AuthoringEntityKind => kind as AuthoringEntityKind

export interface BaseRecord {
  id: string
  name: string
  description: string
  editorial_status: 'DRAFT' | 'REVIEWED' | 'VERIFIED'
  lifecycle_status: 'ACTIVE' | 'DEPRECATED'
}

export interface PositionRecord extends BaseRecord {
  category: string
  aliases: string[]
  applicability: string[]
  learning_priority: number | null
}

export interface StateRecord extends BaseRecord {
  position_id: string
  perspective: 'TOP' | 'BOTTOM' | 'ATTACKER' | 'DEFENDER' | 'NEUTRAL'
  category: string
  control_objective: string
  recognition_cues: string[]
  control_points: string[]
  common_mistakes: string[]
  media_ids: string[]
  terminal: boolean
}

export interface ReactionRecord extends BaseRecord {
  category: string
  visual_cues: string[]
  tactile_cues: string[]
  aliases: string[]
}

export interface TechniqueRecord extends BaseRecord {
  category: string
  aliases: string[]
  applicability: string[]
  difficulty: number | null
  execution_cues: string[]
  common_mistakes: string[]
  concept_ids: string[]
  media_ids: string[]
  source_ids: string[]
}

export interface PrerequisiteRecord extends BaseRecord { category: string }
export interface ConceptRecord extends BaseRecord { category: string }

export interface MediaRecord extends BaseRecord {
  media_type: string
  path_or_url: string
  thumbnail_reference: string | null
  alt_text: string
  creator: string | null
  license: string | null
  copyright_attribution: string | null
  verification_status: string
  source_id: string | null
}

export interface SourceRecord extends BaseRecord {
  author_or_instructor: string | null
  url: string | null
  source_type: string
  publication_date: string | null
  review_notes: string
}

export interface TransitionRecord {
  id: string
  source_state_id: string
  destination_state_id: string
  technique_id: string
  reaction_id: string | null
  prerequisite_ids: string[]
  concept_ids: string[]
  media_ids: string[]
  source_ids: string[]
  description: string
  recognition_cues: string[]
  execution_notes: string
  expected_outcome: string
  failure_considerations: string
  scramble_intensity: number | null
  energy_demand: number | null
  technical_difficulty: number | null
  flexibility_demand: number | null
  inversion_required: boolean | null
  spinal_loading: string | null
  positional_commitment: string | null
  personal_priority: number | null
  rulesets: string[]
  editorial_status: 'DRAFT' | 'REVIEWED' | 'VERIFIED'
  lifecycle_status: 'ACTIVE' | 'DEPRECATED'
}

export type EntityRecord = PositionRecord | StateRecord | ReactionRecord | TechniqueRecord
  | TransitionRecord | PrerequisiteRecord | ConceptRecord | MediaRecord | SourceRecord

export interface WorkspaceSummary {
  id: string
  name: string
  description: string
  baseContentVersion: string
  baseFingerprint: string
  revision: number
  createdAt: string
  modifiedAt: string
  baseIsCurrent: boolean
}

export interface Finding {
  code: string
  severity: string
  entityType: string
  entityId: string | null
  fieldPath: string
  message: string
}

export interface EntityListItem {
  entityType: AuthoringEntityKind
  id: string
  record: unknown
}

export function recordFromUnknown(value: unknown): EntityRecord | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const row = value as Partial<BaseRecord>
  const transition = value as { source_state_id?: unknown; technique_id?: unknown }
  return typeof row.id === 'string' && (typeof row.name === 'string' || typeof transition.source_state_id === 'string' && typeof transition.technique_id === 'string')
    ? value as EntityRecord
    : null
}

export function recordTitle(value: unknown, fallback: string): string {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const row = value as { name?: unknown; id?: unknown; perspective?: unknown }
    if (typeof row.name === 'string') {
      return `${row.name}${typeof row.perspective === 'string' ? ` · ${row.perspective.toLowerCase()}` : ''}`
    }
    if (typeof row.id === 'string') return row.id
  }
  return fallback
}

export const categories: Partial<Record<EntityKindName, string[]>> = {
  POSITION: ['GUARD', 'PIN', 'BACK', 'TURTLE', 'STANDING', 'FRONT_HEADLOCK', 'RECOVERY'],
  STATE: ['STABLE_POSITION', 'TRANSITIONAL_POSITION', 'ATTACK_IN_PROGRESS', 'SUBMISSION_CONTROL', 'DEFENSIVE_EMERGENCY', 'RECOVERY_STATE', 'TERMINAL_OUTCOME'],
  REACTION: ['POSTURE_CHANGE', 'WEIGHT_SHIFT', 'GRIP_CHANGE', 'DEFENSIVE_POST', 'LIMB_EXPOSURE', 'ROTATION', 'DISTANCE_CHANGE', 'ESCAPE_ATTEMPT', 'SUBMISSION_DEFENSE', 'SUBMISSION_OUTCOME', 'CONTROL_LOSS'],
  TECHNIQUE: ['SWEEP', 'SUBMISSION', 'TAKEDOWN', 'GUARD_PASS', 'ESCAPE', 'REVERSAL', 'BACK_TAKE', 'POSITIONAL_ADVANCE', 'CONTROL', 'RETENTION', 'RECOVERY', 'RESET'],
}
