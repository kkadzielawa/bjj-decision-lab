import { describe, expect, it } from 'vitest'
import { makeBlankRecord, mapFindings, sectionPath, suggestId } from './AuthoringStudio'
import { recordFromUnknown, recordTitle } from './types'

describe('Authoring Studio domain helpers', () => {
  it('suggests a stable kebab-case identifier without changing an existing identifier', () => {
    expect(suggestId('Hip Bump Sweep: Bottom / Top')).toBe('hip-bump-sweep-bottom-top')
  })

  it('keeps nullable transition ratings unknown and permits practitioner-initiated actions', () => {
    const record = makeBlankRecord('TRANSITION')
    expect(record.reaction_id).toBeNull()
    expect(record.scramble_intensity).toBeNull()
    expect(record.energy_demand).toBeNull()
    expect(record.inversion_required).toBeNull()
    expect(record.spinal_loading).toBeNull()
    expect(record.positional_commitment).toBeNull()
    expect(record.editorial_status).toBe('DRAFT')
    expect(record.lifecycle_status).toBe('ACTIVE')
    expect(record).not.toHaveProperty('name')
  })

  it('recognizes transition JSON records even though transitions do not have a display name', () => {
    const transition = { id: 'guard-to-mount', source_state_id: 'closed-guard', technique_id: 'hip-bump-sweep' }
    expect(recordFromUnknown(transition)?.id).toBe('guard-to-mount')
    expect(recordTitle(transition, 'fallback')).toBe('guard-to-mount')
    expect(recordFromUnknown({ id: 'unknown' })).toBeNull()
  })

  it('maps finding details without losing a missing entity identifier', () => {
    expect(mapFindings([{ code: 'MISSING_REF', severity: 'ERROR', entityType: 'TRANSITION', entityId: null, fieldPath: 'technique_id', message: 'Select a technique.' }])).toEqual([
      { code: 'MISSING_REF', severity: 'ERROR', entityType: 'TRANSITION', entityId: null, fieldPath: 'technique_id', message: 'Select a technique.' },
    ])
  })

  it('uses the correct section path for every entity type', () => {
    expect(sectionPath('MEDIA')).toBe('/authoring/media')
    expect(sectionPath('PREREQUISITE')).toBe('/authoring/prerequisites')
  })
})
