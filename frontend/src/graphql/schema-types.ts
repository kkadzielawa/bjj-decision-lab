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
  workspaceGraphNeighborhood: WorkspaceGraphProjection;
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
