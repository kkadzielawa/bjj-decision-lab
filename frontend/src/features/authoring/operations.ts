import { gql } from '@apollo/client'

export const AUTHORING_STATUS = gql`
  query AuthoringStatus {
    authoringEnabled
  }
`

export const WORKSPACES = gql`
  query AuthoringWorkspaces($limit: Int!, $offset: Int!) {
    authoringWorkspaces(limit: $limit, offset: $offset) {
      id name description baseContentVersion baseFingerprint revision createdAt modifiedAt baseIsCurrent
    }
  }
`

export const WORKSPACE = gql`
  query AuthoringWorkspace($workspaceId: ID!) {
    authoringWorkspace(workspaceId: $workspaceId) {
      id name description baseContentVersion baseFingerprint revision createdAt modifiedAt baseIsCurrent
    }
  }
`

export const ENTITY_PAGE = gql`
  query AuthoringEntityPage(
    $workspaceId: ID!, $query: String!, $entityType: AuthoringEntityKind,
    $category: String, $editorialStatus: String, $lifecycleStatus: String,
    $limit: Int!, $offset: Int!
  ) {
    authoringEntityPage(
      workspaceId: $workspaceId, query: $query, entityType: $entityType,
      category: $category, editorialStatus: $editorialStatus,
      lifecycleStatus: $lifecycleStatus, limit: $limit, offset: $offset
    ) { totalCount items { entityType id record } }
  }
`

export const ENTITY = gql`
  query AuthoringEntity($workspaceId: ID!, $entityType: AuthoringEntityKind!, $entityId: ID!) {
    authoringEntity(workspaceId: $workspaceId, entityType: $entityType, entityId: $entityId) {
      entityType id record
    }
  }
`

export const VALIDATION = gql`
  query AuthoringValidation($workspaceId: ID!) {
    validateAuthoringWorkspace(workspaceId: $workspaceId) {
      valid revision baseContentVersion baseFingerprint
      findings { code severity entityType entityId fieldPath message }
    }
  }
`

export const WORKSPACE_GRAPH = gql`
  query WorkspaceGraphNeighborhood(
    $workspaceId: ID!, $expectedRevision: Int!, $rootStateId: ID!,
    $mode: WorkspaceGraphMode!, $direction: WorkspaceGraphDirection!,
    $expandedStateIds: [ID!], $maxDepth: Int!, $nodeLimit: Int!, $transitionLimit: Int!,
    $filters: WorkspaceGraphFilters
  ) {
    workspaceGraphNeighborhood(
      workspaceId: $workspaceId, expectedRevision: $expectedRevision, rootStateId: $rootStateId,
      mode: $mode, direction: $direction, expandedStateIds: $expandedStateIds,
      maxDepth: $maxDepth, nodeLimit: $nodeLimit, transitionLimit: $transitionLimit, filters: $filters
    ) {
      workspaceId workspaceRevision mode direction rootStateId baseContentVersion baseFingerprint baseIsCurrent
      maxDepth nodeLimit transitionLimit truncated truncationReason
      states {
        instanceId id name description positionId positionName perspective category controlObjective
        recognitionCues terminal editorialStatus lifecycleStatus available changeCategory
        baselineRecord candidateRecord supportsExpansionIds
        findings { code severity entityType entityId fieldPath message }
      }
      transitions {
        instanceId id sourceStateId sourceStateName destinationStateId destinationStateName
        reactionId reactionName techniqueId techniqueName techniqueCategory prerequisiteIds conceptIds mediaIds sourceIds
        description recognitionCues executionNotes expectedOutcome failureConsiderations
        scrambleIntensity energyDemand technicalDifficulty flexibilityDemand inversionRequired spinalLoading positionalCommitment
        editorialStatus lifecycleStatus available historical changeCategory previousSourceStateId previousDestinationStateId
        baselineRecord candidateRecord supportsExpansionIds
        findings { code severity entityType entityId fieldPath message }
      }
    }
  }
`

export const CHANGE_SET = gql`
  query AuthoringChangeSet($workspaceId: ID!) {
    authoringChangeSet(workspaceId: $workspaceId)
  }
`

export const DEPENDENCIES = gql`
  query AuthoringDependencies($workspaceId: ID!, $entityType: AuthoringEntityKind!, $entityId: ID!) {
    inspectAuthoringDependencies(workspaceId: $workspaceId, entityType: $entityType, entityId: $entityId)
  }
`

export const EXPORT_CANDIDATE = gql`
  query ExportAuthoringCandidate($workspaceId: ID!) {
    exportAuthoringCandidate(workspaceId: $workspaceId)
  }
`

export const CREATE_WORKSPACE = gql`
  mutation CreateAuthoringWorkspace($name: String!, $description: String!) {
    createAuthoringWorkspace(name: $name, description: $description) {
      id name description baseContentVersion baseFingerprint revision createdAt modifiedAt baseIsCurrent
    }
  }
`

export const UPDATE_WORKSPACE = gql`
  mutation UpdateAuthoringWorkspace($workspaceId: ID!, $expectedRevision: Int!, $name: String!, $description: String!) {
    updateAuthoringWorkspace(workspaceId: $workspaceId, expectedRevision: $expectedRevision, name: $name, description: $description) {
      id name description baseContentVersion baseFingerprint revision createdAt modifiedAt baseIsCurrent
    }
  }
`

export const DISCARD_WORKSPACE = gql`
  mutation DiscardAuthoringWorkspace($workspaceId: ID!, $expectedRevision: Int!) {
    discardAuthoringWorkspace(workspaceId: $workspaceId, expectedRevision: $expectedRevision)
  }
`

export const CREATE_ENTITY = gql`
  mutation CreateAuthoringEntity($workspaceId: ID!, $expectedRevision: Int!, $entityType: AuthoringEntityKind!, $record: JSON!) {
    createAuthoringEntity(workspaceId: $workspaceId, expectedRevision: $expectedRevision, entity: { entityType: $entityType, record: $record }) {
      id name revision modifiedAt
    }
  }
`

export const UPDATE_ENTITY = gql`
  mutation UpdateAuthoringEntity($workspaceId: ID!, $expectedRevision: Int!, $entityType: AuthoringEntityKind!, $entityId: ID!, $record: JSON!) {
    updateAuthoringEntity(workspaceId: $workspaceId, expectedRevision: $expectedRevision, entityType: $entityType, entityId: $entityId, record: $record) {
      id name revision modifiedAt
    }
  }
`

export const SET_ENTITY_LIFECYCLE = gql`
  mutation SetAuthoringEntityLifecycle($workspaceId: ID!, $expectedRevision: Int!, $entityType: AuthoringEntityKind!, $entityId: ID!, $deprecate: Boolean!) {
    result: deprecateAuthoringEntity(workspaceId: $workspaceId, expectedRevision: $expectedRevision, entityType: $entityType, entityId: $entityId) @include(if: $deprecate) { id revision }
    reactivated: reactivateAuthoringEntity(workspaceId: $workspaceId, expectedRevision: $expectedRevision, entityType: $entityType, entityId: $entityId) @skip(if: $deprecate) { id revision }
  }
`

export const PREVIEW_PACKAGE = gql`
  mutation PreviewKnowledgePackage($workspaceId: ID!, $package: JSON!) {
    previewKnowledgePackage(workspaceId: $workspaceId, package: $package) {
      valid packageId workspaceRevision baseIsCurrent findings { code severity entityType entityId fieldPath message } changeSet
    }
  }
`

export const APPLY_PACKAGE = gql`
  mutation ApplyKnowledgePackage($workspaceId: ID!, $expectedRevision: Int!, $package: JSON!) {
    applyKnowledgePackage(workspaceId: $workspaceId, expectedRevision: $expectedRevision, package: $package) {
      workspace { id name revision modifiedAt }
      preview { valid packageId workspaceRevision baseIsCurrent findings { code severity entityType entityId fieldPath message } changeSet }
    }
  }
`
