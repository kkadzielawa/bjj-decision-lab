import { MockedProvider, type MockedResponse } from '@apollo/client/testing'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { CurriculumCoverageDashboardQuery } from '../../graphql/generated'
import { CoverageDatasetMode } from '../../graphql/schema-types'
import { CoverageDashboard } from './CoverageDashboard'
import { COVERAGE_DASHBOARD } from './operations'

const workspace = {
  id: 'ws-coverage', name: 'Coverage draft', description: '', baseContentVersion: 'test-1',
  baseFingerprint: 'sha256:test', revision: 3, createdAt: '', modifiedAt: '', baseIsCurrent: true,
}

const data = {
  curriculumCoverageDashboard: {
    summary: {
      analysisSchemaVersion: '1.0.0', profileId: 'controlled-no-gi', profileName: 'Controlled No-Gi', profileVersion: '1.0.0',
      datasetMode: 'WORKSPACE_CANDIDATE', contentVersion: 'test-1', datasetFingerprint: 'sha256:test', workspaceId: 'ws-coverage', workspaceRevision: 3,
      baselineFingerprint: 'sha256:test', baseIsCurrent: true, analysisComplete: true, truncationReasons: [], limits: {},
      positionCount: 1, stateCount: 1, eligibleStateCount: 1, eligibleTransitionCount: 1, positionFamilyCount: 18,
      positionFamilyPresentCount: 1, positionFamilyMissingCount: 17, findingCount: 1, integrityErrorCount: 0,
      highPriorityFindingCount: 1, mediumPriorityFindingCount: 0, lowPriorityFindingCount: 0, informationalFindingCount: 0,
      draftEntityCount: 0, recoverySourceCount: 0, recoveryUnreachableCount: 0, weakComponentCount: 1, strongComponentCount: 1,
      isolatedStateCount: 0, statesWithoutIncomingCount: 0, nonterminalDeadEndCount: 0, statesUnreachableFromEntriesCount: 0,
    },
    positions: [{
      familyId: 'closed-guard', name: 'Closed guard', priority: 1, preference: 'PREFERRED', description: 'Bottom closed-guard options.',
      present: true, positionIds: ['closed-guard'], activePositionIds: ['closed-guard'], activeStateCount: 1, eligibleTransitionCount: 1,
      uniqueTechniqueCount: 1, uniqueReactionCount: 1, editorialReadinessPercent: 100,
      perspectives: [{ perspective: 'BOTTOM', stateCount: 1, eligibleIncomingCount: 0, eligibleOutgoingCount: 1, uniqueReactionCount: 1,
        uniqueTechniqueCount: 1, practitionerInitiatedCount: 0, editorialReadinessPercent: 100, coverageStatus: 'TARGET_MET',
        expectedReactionIds: [], missingExpectedReactionIds: [], stateIds: ['closed-bottom'], positionId: 'closed-guard',
        metrics: [{ dimension: 'OFFENSIVE', label: 'offensive options', status: 'TARGET_MET', applicable: true, actual: 1, minimum: 1, unit: 'options', evidence: ['1 eligible transition'] }],
      }],
    }, {
      familyId: 'knee-shield', name: 'Knee shield', priority: 1, preference: 'PREFERRED', description: 'No exact position mapping yet.',
      present: false, positionIds: [], activePositionIds: [], activeStateCount: 0, eligibleTransitionCount: 0,
      uniqueTechniqueCount: 0, uniqueReactionCount: 0, editorialReadinessPercent: 0,
      perspectives: [{ perspective: 'BOTTOM', stateCount: 0, eligibleIncomingCount: 0, eligibleOutgoingCount: 0, uniqueReactionCount: 0,
        uniqueTechniqueCount: 0, practitionerInitiatedCount: 0, editorialReadinessPercent: 0, coverageStatus: 'MISSING',
        expectedReactionIds: [], missingExpectedReactionIds: [], stateIds: [], positionId: null, metrics: [],
      }],
    }],
    connectivity: {
      analysisComplete: true, weakComponentCount: 1, strongComponentCount: 1, isolatedStateCount: 0,
      statesWithoutIncomingCount: 0, nonterminalDeadEndCount: 0, weakComponentSamples: [], strongComponentSamples: [],
      isolatedStateIds: [], isolatedStateIdsTruncated: false, statesWithoutIncomingIds: [], statesWithoutIncomingIdsTruncated: false,
      nonterminalDeadEndIds: [], nonterminalDeadEndIdsTruncated: false, entryStateIds: ['closed-bottom'], missingEntryStateIds: [],
      goalStateIds: [], missingGoalStateIds: [], reachableFromEntryIds: ['closed-bottom'], unreachableFromEntryIds: [],
      canReachGoalIds: [], unableToReachGoalIds: [], hubs: [],
    },
    findings: { totalCount: 1, limit: 25, offset: 0, items: [{ id: 'finding-1', signature: 'x', code: 'NONTERMINAL_STATE_WITHOUT_EXIT', category: 'STRUCTURE', priority: 'HIGH', entityType: 'STATE', entityId: 'closed-bottom', affectedEntityIds: ['closed-bottom'], affectedEntityCount: 1, positionFamilyId: 'closed-guard', perspective: 'BOTTOM', explanation: 'The state has no exit.', evidence: ['Eligible outgoing transitions: 0'], expectation: null, suggestedAction: 'Review an exit.', editorialStatus: 'DRAFT', datasetFingerprint: 'sha256:test', workspaceRevision: 3 }] },
    profile: { profileId: 'controlled-no-gi', name: 'Controlled No-Gi', description: '', version: '1.0.0' },
  },
} as unknown as CurriculumCoverageDashboardQuery

const mock: MockedResponse = {
  request: { query: COVERAGE_DASHBOARD, variables: {
    datasetMode: CoverageDatasetMode.WorkspaceCandidate, profileId: 'controlled-no-gi', workspaceId: workspace.id,
    expectedRevision: workspace.revision, query: '', priority: null, category: null, positionFamilyId: null,
    perspective: null, entityType: null, editorialStatus: null, limit: 25, offset: 0,
  } },
  result: { data },
}

describe('CoverageDashboard', () => {
  it('renders exact-ID missing families, the profile matrix and evidence-backed findings', async () => {
    render(<MockedProvider mocks={[mock]}><MemoryRouter><CoverageDashboard workspace={workspace} /></MemoryRouter></MockedProvider>)

    expect(await screen.findByText('1 / 18')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Knee shield' })).toBeTruthy()
    expect(screen.getByText('The state has no exit.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Open State · closed-bottom' })).toBeTruthy()
    expect(screen.getByLabelText('Analyze snapshot')).toBeTruthy()
  })
})
