import type * as Types from './schema-types';

/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type AuthoringStatusQueryVariables = Exact<{ [key: string]: never; }>;


export type AuthoringStatusQuery = { authoringEnabled: boolean };

export type AuthoringWorkspacesQueryVariables = Exact<{
  limit: number;
  offset: number;
}>;


export type AuthoringWorkspacesQuery = { authoringWorkspaces: Array<{ id: string, name: string, description: string, baseContentVersion: string, baseFingerprint: string, revision: number, createdAt: string, modifiedAt: string, baseIsCurrent: boolean }> };

export type AuthoringWorkspaceQueryVariables = Exact<{
  workspaceId: string | number;
}>;


export type AuthoringWorkspaceQuery = { authoringWorkspace: { id: string, name: string, description: string, baseContentVersion: string, baseFingerprint: string, revision: number, createdAt: string, modifiedAt: string, baseIsCurrent: boolean } };

export type AuthoringEntityPageQueryVariables = Exact<{
  workspaceId: string | number;
  query: string;
  entityType?: Types.AuthoringEntityKind | null | undefined;
  category?: string | null | undefined;
  editorialStatus?: string | null | undefined;
  lifecycleStatus?: string | null | undefined;
  limit: number;
  offset: number;
}>;


export type AuthoringEntityPageQuery = { authoringEntityPage: { totalCount: number, items: Array<{ entityType: Types.AuthoringEntityKind, id: string, record: unknown }> } };

export type AuthoringEntityQueryVariables = Exact<{
  workspaceId: string | number;
  entityType: Types.AuthoringEntityKind;
  entityId: string | number;
}>;


export type AuthoringEntityQuery = { authoringEntity: { entityType: Types.AuthoringEntityKind, id: string, record: unknown } | null };

export type AuthoringValidationQueryVariables = Exact<{
  workspaceId: string | number;
}>;


export type AuthoringValidationQuery = { validateAuthoringWorkspace: { valid: boolean, revision: number, baseContentVersion: string, baseFingerprint: string, findings: Array<{ code: string, severity: string, entityType: string, entityId: string | null, fieldPath: string, message: string }> } };

export type WorkspaceGraphNeighborhoodQueryVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  rootStateId: string | number;
  mode: Types.WorkspaceGraphMode;
  direction: Types.WorkspaceGraphDirection;
  expandedStateIds?: Array<string | number> | string | number | null | undefined;
  maxDepth: number;
  nodeLimit: number;
  transitionLimit: number;
  filters?: Types.WorkspaceGraphFilters | null | undefined;
}>;


export type WorkspaceGraphNeighborhoodQuery = { workspaceGraphNeighborhood: { workspaceId: string, workspaceRevision: number, mode: string, direction: string, rootStateId: string, baseContentVersion: string, baseFingerprint: string, baseIsCurrent: boolean, maxDepth: number, nodeLimit: number, transitionLimit: number, truncated: boolean, truncationReason: string | null, states: Array<{ instanceId: string, id: string, name: string, description: string, positionId: string, positionName: string, perspective: string, category: string, controlObjective: string, recognitionCues: Array<string>, terminal: boolean, editorialStatus: string, lifecycleStatus: string, available: boolean, changeCategory: string, baselineRecord: unknown, candidateRecord: unknown, supportsExpansionIds: Array<string>, findings: Array<{ code: string, severity: string, entityType: string, entityId: string | null, fieldPath: string, message: string }> }>, transitions: Array<{ instanceId: string, id: string, sourceStateId: string, sourceStateName: string, destinationStateId: string, destinationStateName: string, reactionId: string | null, reactionName: string | null, techniqueId: string, techniqueName: string, techniqueCategory: string | null, prerequisiteIds: Array<string>, conceptIds: Array<string>, mediaIds: Array<string>, sourceIds: Array<string>, description: string, recognitionCues: Array<string>, executionNotes: string, expectedOutcome: string, failureConsiderations: string, scrambleIntensity: number | null, energyDemand: number | null, technicalDifficulty: number | null, flexibilityDemand: number | null, inversionRequired: boolean | null, spinalLoading: string | null, positionalCommitment: string | null, editorialStatus: string, lifecycleStatus: string, available: boolean, historical: boolean, changeCategory: string, previousSourceStateId: string | null, previousDestinationStateId: string | null, baselineRecord: unknown, candidateRecord: unknown, supportsExpansionIds: Array<string>, findings: Array<{ code: string, severity: string, entityType: string, entityId: string | null, fieldPath: string, message: string }> }> } };

export type AuthoringChangeSetQueryVariables = Exact<{
  workspaceId: string | number;
}>;


export type AuthoringChangeSetQuery = { authoringChangeSet: unknown };

export type AuthoringDependenciesQueryVariables = Exact<{
  workspaceId: string | number;
  entityType: Types.AuthoringEntityKind;
  entityId: string | number;
}>;


export type AuthoringDependenciesQuery = { inspectAuthoringDependencies: unknown };

export type ExportAuthoringCandidateQueryVariables = Exact<{
  workspaceId: string | number;
}>;


export type ExportAuthoringCandidateQuery = { exportAuthoringCandidate: string };

export type CreateAuthoringWorkspaceMutationVariables = Exact<{
  name: string;
  description: string;
}>;


export type CreateAuthoringWorkspaceMutation = { createAuthoringWorkspace: { id: string, name: string, description: string, baseContentVersion: string, baseFingerprint: string, revision: number, createdAt: string, modifiedAt: string, baseIsCurrent: boolean } };

export type UpdateAuthoringWorkspaceMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  name: string;
  description: string;
}>;


export type UpdateAuthoringWorkspaceMutation = { updateAuthoringWorkspace: { id: string, name: string, description: string, baseContentVersion: string, baseFingerprint: string, revision: number, createdAt: string, modifiedAt: string, baseIsCurrent: boolean } };

export type DiscardAuthoringWorkspaceMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
}>;


export type DiscardAuthoringWorkspaceMutation = { discardAuthoringWorkspace: boolean };

export type CreateAuthoringEntityMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  entityType: Types.AuthoringEntityKind;
  record: unknown;
}>;


export type CreateAuthoringEntityMutation = { createAuthoringEntity: { id: string, name: string, revision: number, modifiedAt: string } };

export type UpdateAuthoringEntityMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  entityType: Types.AuthoringEntityKind;
  entityId: string | number;
  record: unknown;
}>;


export type UpdateAuthoringEntityMutation = { updateAuthoringEntity: { id: string, name: string, revision: number, modifiedAt: string } };

export type SetAuthoringEntityLifecycleMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  entityType: Types.AuthoringEntityKind;
  entityId: string | number;
  deprecate: boolean;
}>;


export type SetAuthoringEntityLifecycleMutation = { result?: { id: string, revision: number }, reactivated?: { id: string, revision: number } };

export type PreviewKnowledgePackageMutationVariables = Exact<{
  workspaceId: string | number;
  package: unknown;
}>;


export type PreviewKnowledgePackageMutation = { previewKnowledgePackage: { valid: boolean, packageId: string | null, workspaceRevision: number, baseIsCurrent: boolean, changeSet: unknown, findings: Array<{ code: string, severity: string, entityType: string, entityId: string | null, fieldPath: string, message: string }> } };

export type ApplyKnowledgePackageMutationVariables = Exact<{
  workspaceId: string | number;
  expectedRevision: number;
  package: unknown;
}>;


export type ApplyKnowledgePackageMutation = { applyKnowledgePackage: { workspace: { id: string, name: string, revision: number, modifiedAt: string }, preview: { valid: boolean, packageId: string | null, workspaceRevision: number, baseIsCurrent: boolean, changeSet: unknown, findings: Array<{ code: string, severity: string, entityType: string, entityId: string | null, fieldPath: string, message: string }> } } };

export type GraphNeighborhoodQueryVariables = Exact<{
  id: string | number;
  depth: number;
  category?: string | null | undefined;
  direction: string;
}>;


export type GraphNeighborhoodQuery = { graphNeighborhood: { truncated: boolean, states: Array<{ id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, recognitionCues: Array<string>, terminal: boolean, editorialStatus: string, lifecycleStatus: string, position: { id: string, name: string } | null }>, transitions: Array<{ transition: { id: string, description: string, recognitionCues: Array<string>, executionNotes: string, expectedOutcome: string, failureConsiderations: string, scrambleIntensity: number | null, energyDemand: number | null, technicalDifficulty: number | null, inversionRequired: boolean | null, editorialStatus: string, lifecycleStatus: string, source: { id: string, name: string }, destination: { id: string, name: string, perspective: string, category: string, description: string, controlObjective: string, terminal: boolean, position: { id: string, name: string } | null }, technique: { id: string, name: string, category: string, description: string, executionCues: Array<string> }, reaction: { id: string, name: string, category: string, description: string, visualCues: Array<string>, tactileCues: Array<string> } | null, prerequisites: Array<{ id: string, name: string, description: string }> } }> } };

export type GraphStartsQueryVariables = Exact<{ [key: string]: never; }>;


export type GraphStartsQuery = { states: Array<{ id: string, name: string, perspective: string, category: string }> };

export type CurriculumQueryVariables = Exact<{ [key: string]: never; }>;


export type CurriculumQuery = { positions: Array<{ id: string, name: string, category: string, description: string }>, states: Array<{ id: string, name: string, perspective: string, category: string, description: string, controlObjective: string, terminal: boolean, position: { id: string } | null }> };

export type ExploreQueryVariables = Exact<{
  id: string | number;
}>;


export type ExploreQuery = { state: { id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, recognitionCues: Array<string>, terminal: boolean, position: { id: string } | null, transitions: Array<{ id: string, description: string, executionNotes: string, expectedOutcome: string, failureConsiderations: string, scrambleIntensity: number | null, energyDemand: number | null, technique: { id: string, name: string, category: string, description: string, executionCues: Array<string> }, reaction: { id: string, name: string, category: string, visualCues: Array<string>, tactileCues: Array<string> } | null, prerequisites: Array<{ id: string, name: string, description: string }>, destination: { id: string, name: string, perspective: string, category: string, description: string, controlObjective: string, terminal: boolean, position: { id: string } | null } }> } | null };

export type CurriculumPositionsQueryVariables = Exact<{ [key: string]: never; }>;


export type CurriculumPositionsQuery = { positions: Array<{ id: string, name: string, description: string, category: string }>, states: Array<{ id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, terminal: boolean }> };

export type StateExploreQueryVariables = Exact<{
  id: string | number;
}>;


export type StateExploreQuery = { state: { id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, recognitionCues: Array<string>, terminal: boolean, editorialStatus: string, lifecycleStatus: string, position: { id: string, name: string, category: string } | null, transitions: Array<{ id: string, description: string, executionNotes: string, expectedOutcome: string, failureConsiderations: string, scrambleIntensity: number | null, energyDemand: number | null, technicalDifficulty: number | null, inversionRequired: boolean | null, editorialStatus: string, lifecycleStatus: string, source: { id: string, name: string }, destination: { id: string, name: string, perspective: string, category: string }, technique: { id: string, name: string, category: string, description: string, executionCues: Array<string> }, reaction: { id: string, name: string, category: string, visualCues: Array<string>, tactileCues: Array<string> } | null, prerequisites: Array<{ id: string, name: string, description: string }> }> } | null };

export type NeighborhoodQueryVariables = Exact<{
  stateId: string | number;
  depth: number;
  category?: string | null | undefined;
  direction: string;
}>;


export type NeighborhoodQuery = { graphNeighborhood: { truncated: boolean, states: Array<{ id: string, name: string, perspective: string, category: string }>, transitions: Array<{ transition: { id: string, source: { id: string, name: string }, destination: { id: string, name: string }, technique: { id: string, name: string, category: string }, reaction: { id: string, name: string } | null } }> } };

export type TechniqueContextsQueryVariables = Exact<{
  id: string | number;
}>;


export type TechniqueContextsQuery = { technique: { id: string, name: string, editorialStatus: string, lifecycleStatus: string, contexts: Array<{ id: string, source: { id: string, name: string }, destination: { id: string, name: string }, technique: { id: string, name: string } }> } | null };

export type ReactionByIdQueryVariables = Exact<{
  id: string | number;
}>;


export type ReactionByIdQuery = { reaction: { id: string, name: string, editorialStatus: string, lifecycleStatus: string } | null };

export type FindRoutesQueryVariables = Exact<{
  from: string | number;
  to: string | number;
  maxDepth: number;
  maxResults: number;
  avoidInversion: boolean;
}>;


export type FindRoutesQuery = { findPaths: { truncated: boolean, paths: Array<{ states: Array<{ id: string, name: string }>, transitions: Array<{ id: string, technique: { name: string }, reaction: { name: string } | null }> }> } };

export type PositionLibraryQueryVariables = Exact<{ [key: string]: never; }>;


export type PositionLibraryQuery = { positions: Array<{ id: string, name: string, category: string, description: string }>, states: Array<{ id: string, name: string, perspective: string, category: string, position: { id: string } | null }> };

export type TechniqueLibraryQueryVariables = Exact<{ [key: string]: never; }>;


export type TechniqueLibraryQuery = { techniques: Array<{ id: string, name: string, category: string, description: string, aliases: Array<string>, executionCues: Array<string>, applicability: Array<string> }> };
