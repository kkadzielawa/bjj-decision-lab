export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  /** The `JSON` scalar type represents JSON values as specified by [ECMA-404](https://ecma-international.org/wp-content/uploads/ECMA-404_2nd_edition_december_2017.pdf). */
  JSON: { input: unknown; output: unknown; }
};

export type AuthoringEntity = {
  __typename?: 'AuthoringEntity';
  entityType: AuthoringEntityKind;
  id: Scalars['ID']['output'];
  record: Scalars['JSON']['output'];
};

export type AuthoringEntityInput = {
  entityType: AuthoringEntityKind;
  record: Scalars['JSON']['input'];
};

export enum AuthoringEntityKind {
  Concept = 'CONCEPT',
  Media = 'MEDIA',
  Position = 'POSITION',
  Prerequisite = 'PREREQUISITE',
  Reaction = 'REACTION',
  Source = 'SOURCE',
  State = 'STATE',
  Technique = 'TECHNIQUE',
  Transition = 'TRANSITION'
}

export type AuthoringEntityPage = {
  __typename?: 'AuthoringEntityPage';
  items: Array<AuthoringEntity>;
  totalCount: Scalars['Int']['output'];
};

export type AuthoringFinding = {
  __typename?: 'AuthoringFinding';
  code: Scalars['String']['output'];
  entityId?: Maybe<Scalars['ID']['output']>;
  entityType: Scalars['String']['output'];
  fieldPath: Scalars['String']['output'];
  message: Scalars['String']['output'];
  severity: Scalars['String']['output'];
};

export type AuthoringPackageApplyResult = {
  __typename?: 'AuthoringPackageApplyResult';
  preview: AuthoringPackagePreview;
  workspace: AuthoringWorkspace;
};

export type AuthoringPackagePreview = {
  __typename?: 'AuthoringPackagePreview';
  baseIsCurrent: Scalars['Boolean']['output'];
  changeSet?: Maybe<Scalars['JSON']['output']>;
  findings: Array<AuthoringFinding>;
  packageId?: Maybe<Scalars['String']['output']>;
  valid: Scalars['Boolean']['output'];
  workspaceRevision: Scalars['Int']['output'];
};

export type AuthoringValidation = {
  __typename?: 'AuthoringValidation';
  baseContentVersion: Scalars['String']['output'];
  baseFingerprint: Scalars['String']['output'];
  findings: Array<AuthoringFinding>;
  revision: Scalars['Int']['output'];
  valid: Scalars['Boolean']['output'];
};

export type AuthoringWorkspace = {
  __typename?: 'AuthoringWorkspace';
  appliedPackages: Scalars['JSON']['output'];
  baseContentVersion: Scalars['String']['output'];
  baseFingerprint: Scalars['String']['output'];
  baseIsCurrent: Scalars['Boolean']['output'];
  candidateDataset?: Maybe<Scalars['JSON']['output']>;
  createdAt: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  modifiedAt: Scalars['String']['output'];
  name: Scalars['String']['output'];
  revision: Scalars['Int']['output'];
};

export type CoverageComparison = {
  __typename?: 'CoverageComparison';
  baseContentVersion: Scalars['String']['output'];
  baseFingerprint: Scalars['String']['output'];
  baseIsCurrent: Scalars['Boolean']['output'];
  baselineSummary: CoverageSummary;
  candidateFingerprint: Scalars['String']['output'];
  candidateSummary: CoverageSummary;
  eligibleTransitionDelta: Scalars['Int']['output'];
  introducedFindings: Array<CoverageFinding>;
  positionDeltas: Array<CoveragePositionDelta>;
  positionFamilyPresentDelta: Scalars['Int']['output'];
  profileId: Scalars['String']['output'];
  profileVersion: Scalars['String']['output'];
  recoveryUnreachableDelta: Scalars['Int']['output'];
  remainingFindings: Array<CoverageFinding>;
  resolvedFindings: Array<CoverageFinding>;
  stateCountDelta: Scalars['Int']['output'];
  strongComponentDelta: Scalars['Int']['output'];
  weakComponentDelta: Scalars['Int']['output'];
  workspaceId: Scalars['ID']['output'];
  workspaceRevision: Scalars['Int']['output'];
};

export type CoverageComponentSample = {
  __typename?: 'CoverageComponentSample';
  componentId: Scalars['String']['output'];
  positionFamilyIds: Array<Scalars['String']['output']>;
  sampleStateIds: Array<Scalars['String']['output']>;
  stateCount: Scalars['Int']['output'];
  transitionCount: Scalars['Int']['output'];
};

export type CoverageConnectivity = {
  __typename?: 'CoverageConnectivity';
  analysisComplete: Scalars['Boolean']['output'];
  canReachGoalIds: Array<Scalars['String']['output']>;
  degrees: Array<CoverageStateDegree>;
  entryStateIds: Array<Scalars['String']['output']>;
  goalStateIds: Array<Scalars['String']['output']>;
  hubs: Array<CoverageStateDegree>;
  isolatedStateCount: Scalars['Int']['output'];
  isolatedStateIds: Array<Scalars['String']['output']>;
  isolatedStateIdsTruncated: Scalars['Boolean']['output'];
  missingEntryStateIds: Array<Scalars['String']['output']>;
  missingGoalStateIds: Array<Scalars['String']['output']>;
  nonterminalDeadEndCount: Scalars['Int']['output'];
  nonterminalDeadEndIds: Array<Scalars['String']['output']>;
  nonterminalDeadEndIdsTruncated: Scalars['Boolean']['output'];
  reachableFromEntryIds: Array<Scalars['String']['output']>;
  statesWithoutIncomingCount: Scalars['Int']['output'];
  statesWithoutIncomingIds: Array<Scalars['String']['output']>;
  statesWithoutIncomingIdsTruncated: Scalars['Boolean']['output'];
  strongComponentCount: Scalars['Int']['output'];
  strongComponentSamples: Array<CoverageStrongComponentSample>;
  unableToReachGoalIds: Array<Scalars['String']['output']>;
  unreachableFromEntryIds: Array<Scalars['String']['output']>;
  weakComponentCount: Scalars['Int']['output'];
  weakComponentSamples: Array<CoverageComponentSample>;
};

export type CoverageDashboard = {
  __typename?: 'CoverageDashboard';
  connectivity: CoverageConnectivity;
  findings: CoverageFindingPage;
  positions: Array<CoveragePosition>;
  profile: CurriculumCoverageProfile;
  summary: CoverageSummary;
};

export enum CoverageDatasetMode {
  Canonical = 'CANONICAL',
  WorkspaceBaseline = 'WORKSPACE_BASELINE',
  WorkspaceCandidate = 'WORKSPACE_CANDIDATE'
}

export type CoverageDimensionMetric = {
  __typename?: 'CoverageDimensionMetric';
  actual: Scalars['Int']['output'];
  applicable: Scalars['Boolean']['output'];
  dimension: Scalars['String']['output'];
  evidence: Array<Scalars['String']['output']>;
  label: Scalars['String']['output'];
  minimum: Scalars['Int']['output'];
  status: Scalars['String']['output'];
  unit: Scalars['String']['output'];
};

export enum CoverageExportFormat {
  Json = 'JSON',
  Markdown = 'MARKDOWN'
}

export type CoverageFinding = {
  __typename?: 'CoverageFinding';
  affectedEntityCount: Scalars['Int']['output'];
  affectedEntityIds: Array<Scalars['String']['output']>;
  category: Scalars['String']['output'];
  code: Scalars['String']['output'];
  datasetFingerprint: Scalars['String']['output'];
  editorialStatus?: Maybe<Scalars['String']['output']>;
  entityId?: Maybe<Scalars['ID']['output']>;
  entityType: Scalars['String']['output'];
  evidence: Array<Scalars['String']['output']>;
  expectation?: Maybe<Scalars['String']['output']>;
  explanation: Scalars['String']['output'];
  id: Scalars['String']['output'];
  perspective?: Maybe<Scalars['String']['output']>;
  positionFamilyId?: Maybe<Scalars['String']['output']>;
  priority: Scalars['String']['output'];
  signature: Scalars['String']['output'];
  suggestedAction: Scalars['String']['output'];
  workspaceRevision?: Maybe<Scalars['Int']['output']>;
};

export enum CoverageFindingCategory {
  Connectivity = 'CONNECTIVITY',
  Coverage = 'COVERAGE',
  Editorial = 'EDITORIAL',
  Integrity = 'INTEGRITY',
  Reaction = 'REACTION',
  Recovery = 'RECOVERY',
  Reuse = 'REUSE',
  Structure = 'STRUCTURE'
}

export type CoverageFindingPage = {
  __typename?: 'CoverageFindingPage';
  items: Array<CoverageFinding>;
  limit: Scalars['Int']['output'];
  offset: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
};

export enum CoverageFindingPriority {
  High = 'HIGH',
  Informational = 'INFORMATIONAL',
  IntegrityError = 'INTEGRITY_ERROR',
  Low = 'LOW',
  Medium = 'MEDIUM'
}

export type CoveragePosition = {
  __typename?: 'CoveragePosition';
  activePositionIds: Array<Scalars['String']['output']>;
  activeStateCount: Scalars['Int']['output'];
  description: Scalars['String']['output'];
  editorialReadinessPercent: Scalars['Int']['output'];
  eligibleTransitionCount: Scalars['Int']['output'];
  familyId: Scalars['String']['output'];
  name: Scalars['String']['output'];
  perspectives: Array<CoveragePositionPerspective>;
  positionIds: Array<Scalars['String']['output']>;
  preference: Scalars['String']['output'];
  present: Scalars['Boolean']['output'];
  priority: Scalars['Int']['output'];
  uniqueReactionCount: Scalars['Int']['output'];
  uniqueTechniqueCount: Scalars['Int']['output'];
};

export type CoveragePositionDelta = {
  __typename?: 'CoveragePositionDelta';
  baselineEditorialReadinessPercent: Scalars['Int']['output'];
  baselinePresent: Scalars['Boolean']['output'];
  baselineStateCount: Scalars['Int']['output'];
  baselineTransitionCount: Scalars['Int']['output'];
  candidateEditorialReadinessPercent: Scalars['Int']['output'];
  candidatePresent: Scalars['Boolean']['output'];
  candidateStateCount: Scalars['Int']['output'];
  candidateTransitionCount: Scalars['Int']['output'];
  familyId: Scalars['String']['output'];
  name: Scalars['String']['output'];
  stateCountDelta: Scalars['Int']['output'];
  transitionCountDelta: Scalars['Int']['output'];
};

export type CoveragePositionPerspective = {
  __typename?: 'CoveragePositionPerspective';
  coverageStatus: Scalars['String']['output'];
  editorialReadinessPercent: Scalars['Int']['output'];
  eligibleIncomingCount: Scalars['Int']['output'];
  eligibleOutgoingCount: Scalars['Int']['output'];
  expectedReactionIds: Array<Scalars['String']['output']>;
  metrics: Array<CoverageDimensionMetric>;
  missingExpectedReactionIds: Array<Scalars['String']['output']>;
  perspective: Scalars['String']['output'];
  positionId?: Maybe<Scalars['ID']['output']>;
  practitionerInitiatedCount: Scalars['Int']['output'];
  stateCount: Scalars['Int']['output'];
  stateIds: Array<Scalars['String']['output']>;
  uniqueReactionCount: Scalars['Int']['output'];
  uniqueTechniqueCount: Scalars['Int']['output'];
};

export type CoverageProfileExpectation = {
  __typename?: 'CoverageProfileExpectation';
  expectedReactionIds: Array<Scalars['String']['output']>;
  metrics: Scalars['JSON']['output'];
  perspective: Scalars['String']['output'];
};

export type CoverageProfileFamily = {
  __typename?: 'CoverageProfileFamily';
  description: Scalars['String']['output'];
  expectations: Array<CoverageProfileExpectation>;
  id: Scalars['String']['output'];
  name: Scalars['String']['output'];
  positionIds: Array<Scalars['String']['output']>;
  preference: Scalars['String']['output'];
  priority: Scalars['Int']['output'];
};

export type CoverageReactionResponse = {
  __typename?: 'CoverageReactionResponse';
  expected: Scalars['Boolean']['output'];
  reactionId: Scalars['ID']['output'];
  reactionName: Scalars['String']['output'];
  responseCount: Scalars['Int']['output'];
  responseKind: Scalars['String']['output'];
  stateId: Scalars['ID']['output'];
  transitionIds: Array<Scalars['String']['output']>;
};

export type CoverageState = {
  __typename?: 'CoverageState';
  advancementOptionCount: Scalars['Int']['output'];
  category: Scalars['String']['output'];
  chainingDestinationCount: Scalars['Int']['output'];
  defensiveOptionCount: Scalars['Int']['output'];
  editorialReadinessPercent: Scalars['Int']['output'];
  editorialStatus: Scalars['String']['output'];
  eligibleIncomingCount: Scalars['Int']['output'];
  eligibleOutgoingCount: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  mediaReferenceCount: Scalars['Int']['output'];
  missingDocumentationFields: Array<Scalars['String']['output']>;
  name: Scalars['String']['output'];
  offensiveOptionCount: Scalars['Int']['output'];
  perspective: Scalars['String']['output'];
  positionFamilyId?: Maybe<Scalars['String']['output']>;
  positionId: Scalars['ID']['output'];
  positionName: Scalars['String']['output'];
  practitionerInitiatedCount: Scalars['Int']['output'];
  reactionGroups: Array<CoverageReactionResponse>;
  recoveryOptionCount: Scalars['Int']['output'];
  recoveryRouteStatus: Scalars['String']['output'];
  recoveryRouteSteps?: Maybe<Scalars['Int']['output']>;
  retentionOptionCount: Scalars['Int']['output'];
  sourceReferenceCount: Scalars['Int']['output'];
  submissionOptionCount: Scalars['Int']['output'];
  terminal: Scalars['Boolean']['output'];
  unclassifiedTransitionCount: Scalars['Int']['output'];
  uniqueIncomingSourceCount: Scalars['Int']['output'];
  uniqueOutgoingDestinationCount: Scalars['Int']['output'];
  uniqueReactionCount: Scalars['Int']['output'];
  uniqueTechniqueCount: Scalars['Int']['output'];
};

export type CoverageStateDegree = {
  __typename?: 'CoverageStateDegree';
  incomingTransitionDegree: Scalars['Int']['output'];
  outgoingTransitionDegree: Scalars['Int']['output'];
  perspective: Scalars['String']['output'];
  positionFamilyId?: Maybe<Scalars['String']['output']>;
  positionId: Scalars['ID']['output'];
  reachablePositionFamilyCount?: Maybe<Scalars['Int']['output']>;
  stateId: Scalars['ID']['output'];
  stateName: Scalars['String']['output'];
  uniqueIncomingNeighborCount: Scalars['Int']['output'];
  uniqueNeighborCount: Scalars['Int']['output'];
  uniqueOutgoingNeighborCount: Scalars['Int']['output'];
};

export type CoverageStatePage = {
  __typename?: 'CoverageStatePage';
  items: Array<CoverageState>;
  limit: Scalars['Int']['output'];
  offset: Scalars['Int']['output'];
  totalCount: Scalars['Int']['output'];
};

export type CoverageStrongComponentSample = {
  __typename?: 'CoverageStrongComponentSample';
  componentId: Scalars['String']['output'];
  sampleStateIds: Array<Scalars['String']['output']>;
  stateCount: Scalars['Int']['output'];
};

export type CoverageSummary = {
  __typename?: 'CoverageSummary';
  analysisComplete: Scalars['Boolean']['output'];
  analysisSchemaVersion: Scalars['String']['output'];
  baseIsCurrent?: Maybe<Scalars['Boolean']['output']>;
  baselineFingerprint?: Maybe<Scalars['String']['output']>;
  contentVersion: Scalars['String']['output'];
  datasetFingerprint: Scalars['String']['output'];
  datasetMode: Scalars['String']['output'];
  draftEntityCount: Scalars['Int']['output'];
  eligibleStateCount: Scalars['Int']['output'];
  eligibleTransitionCount: Scalars['Int']['output'];
  findingCount: Scalars['Int']['output'];
  highPriorityFindingCount: Scalars['Int']['output'];
  informationalFindingCount: Scalars['Int']['output'];
  integrityErrorCount: Scalars['Int']['output'];
  isolatedStateCount: Scalars['Int']['output'];
  limits: Scalars['JSON']['output'];
  lowPriorityFindingCount: Scalars['Int']['output'];
  mediumPriorityFindingCount: Scalars['Int']['output'];
  nonterminalDeadEndCount: Scalars['Int']['output'];
  positionCount: Scalars['Int']['output'];
  positionFamilyCount: Scalars['Int']['output'];
  positionFamilyMissingCount: Scalars['Int']['output'];
  positionFamilyPresentCount: Scalars['Int']['output'];
  profileId: Scalars['String']['output'];
  profileName: Scalars['String']['output'];
  profileVersion: Scalars['String']['output'];
  recoverySourceCount: Scalars['Int']['output'];
  recoveryUnreachableCount?: Maybe<Scalars['Int']['output']>;
  stateCount: Scalars['Int']['output'];
  statesUnreachableFromEntriesCount: Scalars['Int']['output'];
  statesWithoutIncomingCount: Scalars['Int']['output'];
  strongComponentCount: Scalars['Int']['output'];
  truncationReasons: Array<Scalars['String']['output']>;
  weakComponentCount: Scalars['Int']['output'];
  workspaceId?: Maybe<Scalars['ID']['output']>;
  workspaceRevision?: Maybe<Scalars['Int']['output']>;
};

export type CurriculumCoverageProfile = {
  __typename?: 'CurriculumCoverageProfile';
  applicableRulesets: Array<Scalars['String']['output']>;
  description: Scalars['String']['output'];
  excludedPositionFamilyIds: Array<Scalars['String']['output']>;
  families: Array<CoverageProfileFamily>;
  movementPreferences: Scalars['JSON']['output'];
  name: Scalars['String']['output'];
  preferredPositionFamilyIds: Array<Scalars['String']['output']>;
  preferredStateCategories: Array<Scalars['String']['output']>;
  preferredTechniqueCategories: Array<Scalars['String']['output']>;
  profileId: Scalars['String']['output'];
  schemaVersion: Scalars['String']['output'];
  version: Scalars['String']['output'];
};

export type GraphNeighborhood = {
  __typename?: 'GraphNeighborhood';
  states: Array<State>;
  transitions: Array<NeighborhoodTransition>;
  truncated: Scalars['Boolean']['output'];
};

export type Media = {
  __typename?: 'Media';
  altText: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  mediaType: Scalars['String']['output'];
  pathOrUrl: Scalars['String']['output'];
  title: Scalars['String']['output'];
  verificationStatus: Scalars['String']['output'];
};

export type Mutation = {
  __typename?: 'Mutation';
  applyKnowledgePackage: AuthoringPackageApplyResult;
  createAuthoringEntity: AuthoringWorkspace;
  createAuthoringWorkspace: AuthoringWorkspace;
  deprecateAuthoringEntity: AuthoringWorkspace;
  discardAuthoringWorkspace: Scalars['Boolean']['output'];
  previewKnowledgePackage: AuthoringPackagePreview;
  reactivateAuthoringEntity: AuthoringWorkspace;
  updateAuthoringEntity: AuthoringWorkspace;
  updateAuthoringWorkspace: AuthoringWorkspace;
};


export type MutationApplyKnowledgePackageArgs = {
  expectedRevision: Scalars['Int']['input'];
  package: Scalars['JSON']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationCreateAuthoringEntityArgs = {
  entity: AuthoringEntityInput;
  expectedRevision: Scalars['Int']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationCreateAuthoringWorkspaceArgs = {
  description?: Scalars['String']['input'];
  name: Scalars['String']['input'];
};


export type MutationDeprecateAuthoringEntityArgs = {
  entityId: Scalars['ID']['input'];
  entityType: AuthoringEntityKind;
  expectedRevision: Scalars['Int']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationDiscardAuthoringWorkspaceArgs = {
  expectedRevision: Scalars['Int']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationPreviewKnowledgePackageArgs = {
  package: Scalars['JSON']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationReactivateAuthoringEntityArgs = {
  entityId: Scalars['ID']['input'];
  entityType: AuthoringEntityKind;
  expectedRevision: Scalars['Int']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationUpdateAuthoringEntityArgs = {
  entityId: Scalars['ID']['input'];
  entityType: AuthoringEntityKind;
  expectedRevision: Scalars['Int']['input'];
  record: Scalars['JSON']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type MutationUpdateAuthoringWorkspaceArgs = {
  description?: Scalars['String']['input'];
  expectedRevision: Scalars['Int']['input'];
  name: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};

export type NeighborhoodTransition = {
  __typename?: 'NeighborhoodTransition';
  transition: Transition;
};

export type Path = {
  __typename?: 'Path';
  states: Array<State>;
  transitions: Array<Transition>;
};

export type PathResult = {
  __typename?: 'PathResult';
  paths: Array<Path>;
  truncated: Scalars['Boolean']['output'];
};

export type Position = {
  __typename?: 'Position';
  aliases: Array<Scalars['String']['output']>;
  category: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type Prerequisite = {
  __typename?: 'Prerequisite';
  category: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type Query = {
  __typename?: 'Query';
  authoringChangeSet: Scalars['JSON']['output'];
  authoringEnabled: Scalars['Boolean']['output'];
  authoringEntity?: Maybe<AuthoringEntity>;
  authoringEntityPage: AuthoringEntityPage;
  authoringWorkspace: AuthoringWorkspace;
  authoringWorkspaces: Array<AuthoringWorkspace>;
  curriculumCoverageDashboard: CoverageDashboard;
  curriculumCoverageExport: Scalars['String']['output'];
  curriculumCoverageProfiles: Array<CurriculumCoverageProfile>;
  curriculumCoverageSummary: CoverageSummary;
  curriculumPositionCoverage: Array<CoveragePosition>;
  exportAuthoringCandidate: Scalars['String']['output'];
  findPaths: PathResult;
  graphNeighborhood: GraphNeighborhood;
  incomingTransitions: Array<Transition>;
  inspectAuthoringDependencies: Scalars['JSON']['output'];
  media?: Maybe<Media>;
  outgoingTransitions: Array<Transition>;
  position?: Maybe<Position>;
  positions: Array<Position>;
  reaction?: Maybe<Reaction>;
  reactions: Array<Reaction>;
  searchAuthoringEntities: Array<AuthoringEntity>;
  searchKnowledge: Array<SearchHit>;
  source?: Maybe<Source>;
  state?: Maybe<State>;
  states: Array<State>;
  technique?: Maybe<Technique>;
  techniques: Array<Technique>;
  transition?: Maybe<Transition>;
  validateAuthoringWorkspace: AuthoringValidation;
  workspaceConnectivityAnalysis: CoverageConnectivity;
  workspaceCoverageComparison: CoverageComparison;
  workspaceCoverageFindings: CoverageFindingPage;
  workspaceCoverageState?: Maybe<CoverageState>;
  workspaceGraphNeighborhood: WorkspaceGraphProjection;
  workspaceStateCoverage: CoverageStatePage;
};


export type QueryAuthoringChangeSetArgs = {
  workspaceId: Scalars['ID']['input'];
};


export type QueryAuthoringEntityArgs = {
  entityId: Scalars['ID']['input'];
  entityType: AuthoringEntityKind;
  workspaceId: Scalars['ID']['input'];
};


export type QueryAuthoringEntityPageArgs = {
  category?: InputMaybe<Scalars['String']['input']>;
  editorialStatus?: InputMaybe<Scalars['String']['input']>;
  entityType?: InputMaybe<AuthoringEntityKind>;
  lifecycleStatus?: InputMaybe<Scalars['String']['input']>;
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
  query?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QueryAuthoringWorkspaceArgs = {
  workspaceId: Scalars['ID']['input'];
};


export type QueryAuthoringWorkspacesArgs = {
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
};


export type QueryCurriculumCoverageDashboardArgs = {
  category?: InputMaybe<CoverageFindingCategory>;
  datasetMode?: CoverageDatasetMode;
  editorialStatus?: InputMaybe<Scalars['String']['input']>;
  entityType?: InputMaybe<Scalars['String']['input']>;
  expectedRevision?: InputMaybe<Scalars['Int']['input']>;
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
  perspective?: InputMaybe<Scalars['String']['input']>;
  positionFamilyId?: InputMaybe<Scalars['String']['input']>;
  priority?: InputMaybe<CoverageFindingPriority>;
  profileId?: Scalars['String']['input'];
  query?: Scalars['String']['input'];
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryCurriculumCoverageExportArgs = {
  datasetMode?: CoverageDatasetMode;
  expectedRevision?: InputMaybe<Scalars['Int']['input']>;
  exportFormat: CoverageExportFormat;
  profileId?: Scalars['String']['input'];
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryCurriculumCoverageSummaryArgs = {
  datasetMode?: CoverageDatasetMode;
  expectedRevision?: InputMaybe<Scalars['Int']['input']>;
  profileId?: Scalars['String']['input'];
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryCurriculumPositionCoverageArgs = {
  datasetMode?: CoverageDatasetMode;
  expectedRevision?: InputMaybe<Scalars['Int']['input']>;
  profileId?: Scalars['String']['input'];
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryExportAuthoringCandidateArgs = {
  workspaceId: Scalars['ID']['input'];
};


export type QueryFindPathsArgs = {
  avoidInversion?: Scalars['Boolean']['input'];
  fromStateId: Scalars['ID']['input'];
  maxDepth?: Scalars['Int']['input'];
  maxResults?: Scalars['Int']['input'];
  toStateId: Scalars['ID']['input'];
};


export type QueryGraphNeighborhoodArgs = {
  category?: InputMaybe<Scalars['String']['input']>;
  depth?: Scalars['Int']['input'];
  direction?: Scalars['String']['input'];
  stateId: Scalars['ID']['input'];
};


export type QueryIncomingTransitionsArgs = {
  stateId: Scalars['ID']['input'];
};


export type QueryInspectAuthoringDependenciesArgs = {
  entityId: Scalars['ID']['input'];
  entityType: AuthoringEntityKind;
  workspaceId: Scalars['ID']['input'];
};


export type QueryMediaArgs = {
  id: Scalars['ID']['input'];
};


export type QueryOutgoingTransitionsArgs = {
  reactionId?: InputMaybe<Scalars['ID']['input']>;
  stateId: Scalars['ID']['input'];
};


export type QueryPositionArgs = {
  id: Scalars['ID']['input'];
};


export type QueryReactionArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySearchAuthoringEntitiesArgs = {
  entityType?: InputMaybe<AuthoringEntityKind>;
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
  query?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QuerySearchKnowledgeArgs = {
  query: Scalars['String']['input'];
};


export type QuerySourceArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStateArgs = {
  id: Scalars['ID']['input'];
};


export type QueryStatesArgs = {
  positionId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryTechniqueArgs = {
  id: Scalars['ID']['input'];
};


export type QueryTechniquesArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryTransitionArgs = {
  id: Scalars['ID']['input'];
};


export type QueryValidateAuthoringWorkspaceArgs = {
  workspaceId: Scalars['ID']['input'];
};


export type QueryWorkspaceConnectivityAnalysisArgs = {
  datasetMode?: CoverageDatasetMode;
  expectedRevision: Scalars['Int']['input'];
  profileId?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QueryWorkspaceCoverageComparisonArgs = {
  expectedRevision: Scalars['Int']['input'];
  profileId?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QueryWorkspaceCoverageFindingsArgs = {
  category?: InputMaybe<CoverageFindingCategory>;
  datasetMode?: CoverageDatasetMode;
  editorialStatus?: InputMaybe<Scalars['String']['input']>;
  entityType?: InputMaybe<Scalars['String']['input']>;
  expectedRevision: Scalars['Int']['input'];
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
  perspective?: InputMaybe<Scalars['String']['input']>;
  positionFamilyId?: InputMaybe<Scalars['String']['input']>;
  priority?: InputMaybe<CoverageFindingPriority>;
  profileId?: Scalars['String']['input'];
  query?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QueryWorkspaceCoverageStateArgs = {
  datasetMode?: CoverageDatasetMode;
  expectedRevision?: InputMaybe<Scalars['Int']['input']>;
  profileId?: Scalars['String']['input'];
  stateId: Scalars['ID']['input'];
  workspaceId?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryWorkspaceGraphNeighborhoodArgs = {
  direction?: WorkspaceGraphDirection;
  expandedStateIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  expectedRevision: Scalars['Int']['input'];
  filters?: InputMaybe<WorkspaceGraphFilters>;
  maxDepth?: Scalars['Int']['input'];
  mode?: WorkspaceGraphMode;
  nodeLimit?: Scalars['Int']['input'];
  rootStateId: Scalars['ID']['input'];
  transitionLimit?: Scalars['Int']['input'];
  workspaceId: Scalars['ID']['input'];
};


export type QueryWorkspaceStateCoverageArgs = {
  datasetMode?: CoverageDatasetMode;
  editorialStatus?: InputMaybe<Scalars['String']['input']>;
  expectedRevision: Scalars['Int']['input'];
  limit?: Scalars['Int']['input'];
  offset?: Scalars['Int']['input'];
  perspective?: InputMaybe<Scalars['String']['input']>;
  positionFamilyId?: InputMaybe<Scalars['String']['input']>;
  profileId?: Scalars['String']['input'];
  query?: Scalars['String']['input'];
  workspaceId: Scalars['ID']['input'];
};

export type Reaction = {
  __typename?: 'Reaction';
  category: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
  tactileCues: Array<Scalars['String']['output']>;
  visualCues: Array<Scalars['String']['output']>;
};

export type SearchHit = {
  __typename?: 'SearchHit';
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  kind: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type Source = {
  __typename?: 'Source';
  authorOrInstructor?: Maybe<Scalars['String']['output']>;
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  reviewNotes: Scalars['String']['output'];
  sourceType: Scalars['String']['output'];
  title: Scalars['String']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

export type State = {
  __typename?: 'State';
  category: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  controlObjective: Scalars['String']['output'];
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
  perspective: Scalars['String']['output'];
  position?: Maybe<Position>;
  recognitionCues: Array<Scalars['String']['output']>;
  terminal: Scalars['Boolean']['output'];
  transitions: Array<Transition>;
};


export type StateTransitionsArgs = {
  reactionId?: InputMaybe<Scalars['ID']['input']>;
};

export type Technique = {
  __typename?: 'Technique';
  aliases: Array<Scalars['String']['output']>;
  applicability: Array<Scalars['String']['output']>;
  category: Scalars['String']['output'];
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  contexts: Array<Transition>;
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  executionCues: Array<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
};

export type Transition = {
  __typename?: 'Transition';
  /** @deprecated Use editorialStatus. */
  contentStatus: Scalars['String']['output'];
  description: Scalars['String']['output'];
  destination: State;
  editorialStatus: Scalars['String']['output'];
  energyDemand?: Maybe<Scalars['Int']['output']>;
  executionNotes: Scalars['String']['output'];
  expectedOutcome: Scalars['String']['output'];
  failureConsiderations: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  inversionRequired?: Maybe<Scalars['Boolean']['output']>;
  lifecycleStatus: Scalars['String']['output'];
  prerequisites: Array<Prerequisite>;
  reaction?: Maybe<Reaction>;
  recognitionCues: Array<Scalars['String']['output']>;
  scrambleIntensity?: Maybe<Scalars['Int']['output']>;
  source: State;
  technicalDifficulty?: Maybe<Scalars['Int']['output']>;
  technique: Technique;
};

export enum WorkspaceGraphDirection {
  Both = 'BOTH',
  Incoming = 'INCOMING',
  Outgoing = 'OUTGOING'
}

export type WorkspaceGraphFilters = {
  changeCategory?: InputMaybe<Scalars['String']['input']>;
  editorialStatus?: InputMaybe<Scalars['String']['input']>;
  inversionRequired?: InputMaybe<Scalars['String']['input']>;
  lifecycleStatus?: InputMaybe<Scalars['String']['input']>;
  perspective?: InputMaybe<Scalars['String']['input']>;
  positionId?: InputMaybe<Scalars['ID']['input']>;
  practitionerInitiated?: InputMaybe<Scalars['Boolean']['input']>;
  scrambleIntensity?: InputMaybe<Scalars['Int']['input']>;
  technicalDifficulty?: InputMaybe<Scalars['Int']['input']>;
  techniqueCategory?: InputMaybe<Scalars['String']['input']>;
};

export enum WorkspaceGraphMode {
  Baseline = 'BASELINE',
  Candidate = 'CANDIDATE',
  Comparison = 'COMPARISON'
}

export type WorkspaceGraphProjection = {
  __typename?: 'WorkspaceGraphProjection';
  baseContentVersion: Scalars['String']['output'];
  baseFingerprint: Scalars['String']['output'];
  baseIsCurrent: Scalars['Boolean']['output'];
  direction: Scalars['String']['output'];
  maxDepth: Scalars['Int']['output'];
  mode: Scalars['String']['output'];
  nodeLimit: Scalars['Int']['output'];
  rootStateId: Scalars['ID']['output'];
  states: Array<WorkspaceGraphState>;
  transitionLimit: Scalars['Int']['output'];
  transitions: Array<WorkspaceGraphTransition>;
  truncated: Scalars['Boolean']['output'];
  truncationReason?: Maybe<Scalars['String']['output']>;
  workspaceId: Scalars['ID']['output'];
  workspaceRevision: Scalars['Int']['output'];
};

export type WorkspaceGraphState = {
  __typename?: 'WorkspaceGraphState';
  available: Scalars['Boolean']['output'];
  baselineRecord?: Maybe<Scalars['JSON']['output']>;
  candidateRecord?: Maybe<Scalars['JSON']['output']>;
  category: Scalars['String']['output'];
  changeCategory: Scalars['String']['output'];
  controlObjective: Scalars['String']['output'];
  description: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  findings: Array<AuthoringFinding>;
  id: Scalars['ID']['output'];
  instanceId: Scalars['String']['output'];
  lifecycleStatus: Scalars['String']['output'];
  name: Scalars['String']['output'];
  perspective: Scalars['String']['output'];
  positionId: Scalars['ID']['output'];
  positionName: Scalars['String']['output'];
  recognitionCues: Array<Scalars['String']['output']>;
  supportsExpansionIds: Array<Scalars['String']['output']>;
  terminal: Scalars['Boolean']['output'];
};

export type WorkspaceGraphTransition = {
  __typename?: 'WorkspaceGraphTransition';
  available: Scalars['Boolean']['output'];
  baselineRecord?: Maybe<Scalars['JSON']['output']>;
  candidateRecord?: Maybe<Scalars['JSON']['output']>;
  changeCategory: Scalars['String']['output'];
  conceptIds: Array<Scalars['String']['output']>;
  description: Scalars['String']['output'];
  destinationStateId: Scalars['ID']['output'];
  destinationStateName: Scalars['String']['output'];
  editorialStatus: Scalars['String']['output'];
  energyDemand?: Maybe<Scalars['Int']['output']>;
  executionNotes: Scalars['String']['output'];
  expectedOutcome: Scalars['String']['output'];
  failureConsiderations: Scalars['String']['output'];
  findings: Array<AuthoringFinding>;
  flexibilityDemand?: Maybe<Scalars['Int']['output']>;
  historical: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  instanceId: Scalars['String']['output'];
  inversionRequired?: Maybe<Scalars['Boolean']['output']>;
  lifecycleStatus: Scalars['String']['output'];
  mediaIds: Array<Scalars['String']['output']>;
  positionalCommitment?: Maybe<Scalars['String']['output']>;
  prerequisiteIds: Array<Scalars['String']['output']>;
  previousDestinationStateId?: Maybe<Scalars['ID']['output']>;
  previousSourceStateId?: Maybe<Scalars['ID']['output']>;
  reactionId?: Maybe<Scalars['ID']['output']>;
  reactionName?: Maybe<Scalars['String']['output']>;
  recognitionCues: Array<Scalars['String']['output']>;
  scrambleIntensity?: Maybe<Scalars['Int']['output']>;
  sourceIds: Array<Scalars['String']['output']>;
  sourceStateId: Scalars['ID']['output'];
  sourceStateName: Scalars['String']['output'];
  spinalLoading?: Maybe<Scalars['String']['output']>;
  supportsExpansionIds: Array<Scalars['String']['output']>;
  technicalDifficulty?: Maybe<Scalars['Int']['output']>;
  techniqueCategory?: Maybe<Scalars['String']['output']>;
  techniqueId: Scalars['ID']['output'];
  techniqueName: Scalars['String']['output'];
};
