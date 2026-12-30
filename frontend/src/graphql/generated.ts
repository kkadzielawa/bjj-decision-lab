export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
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
  findPaths: PathResult;
  graphNeighborhood: GraphNeighborhood;
  incomingTransitions: Array<Transition>;
  media?: Maybe<Media>;
  outgoingTransitions: Array<Transition>;
  position?: Maybe<Position>;
  positions: Array<Position>;
  reaction?: Maybe<Reaction>;
  reactions: Array<Reaction>;
  searchKnowledge: Array<SearchHit>;
  source?: Maybe<Source>;
  state?: Maybe<State>;
  states: Array<State>;
  technique?: Maybe<Technique>;
  techniques: Array<Technique>;
  transition?: Maybe<Transition>;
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

/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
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
