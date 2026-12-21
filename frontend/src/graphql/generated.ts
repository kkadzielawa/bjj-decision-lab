export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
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
};

export type Media = {
  __typename?: 'Media';
  altText: Scalars['String']['output'];
  id: Scalars['ID']['output'];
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
  contentStatus: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type Prerequisite = {
  __typename?: 'Prerequisite';
  category: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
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
  reactions: Array<Reaction>;
  searchKnowledge: Array<SearchHit>;
  source?: Maybe<Source>;
  state?: Maybe<State>;
  states: Array<State>;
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


export type QueryTechniquesArgs = {
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QueryTransitionArgs = {
  id: Scalars['ID']['input'];
};

export type Reaction = {
  __typename?: 'Reaction';
  category: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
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
  id: Scalars['ID']['output'];
  reviewNotes: Scalars['String']['output'];
  sourceType: Scalars['String']['output'];
  title: Scalars['String']['output'];
  url?: Maybe<Scalars['String']['output']>;
};

export type State = {
  __typename?: 'State';
  category: Scalars['String']['output'];
  contentStatus: Scalars['String']['output'];
  controlObjective: Scalars['String']['output'];
  description: Scalars['String']['output'];
  id: Scalars['ID']['output'];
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
  description: Scalars['String']['output'];
  executionCues: Array<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type Transition = {
  __typename?: 'Transition';
  description: Scalars['String']['output'];
  destination: State;
  energyDemand?: Maybe<Scalars['Int']['output']>;
  executionNotes: Scalars['String']['output'];
  expectedOutcome: Scalars['String']['output'];
  failureConsiderations: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  inversionRequired?: Maybe<Scalars['Boolean']['output']>;
  prerequisites: Array<Prerequisite>;
  reaction?: Maybe<Reaction>;
  scrambleIntensity?: Maybe<Scalars['Int']['output']>;
  source: State;
  technicalDifficulty?: Maybe<Scalars['Int']['output']>;
  technique: Technique;
};

export type CurriculumPositionsQueryVariables = Exact<{ [key: string]: never; }>;


export type CurriculumPositionsQuery = { __typename?: 'Query', positions: Array<{ __typename?: 'Position', id: string, name: string, description: string, category: string }>, states: Array<{ __typename?: 'State', id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, terminal: boolean }> };

export type StateExploreQueryVariables = Exact<{
  id: Scalars['ID']['input'];
}>;


export type StateExploreQuery = { __typename?: 'Query', state?: { __typename?: 'State', id: string, name: string, description: string, perspective: string, category: string, controlObjective: string, recognitionCues: Array<string>, terminal: boolean, position?: { __typename?: 'Position', id: string, name: string, category: string } | null, transitions: Array<{ __typename?: 'Transition', id: string, description: string, executionNotes: string, expectedOutcome: string, failureConsiderations: string, scrambleIntensity?: number | null, energyDemand?: number | null, technicalDifficulty?: number | null, inversionRequired?: boolean | null, source: { __typename?: 'State', id: string, name: string }, destination: { __typename?: 'State', id: string, name: string, perspective: string, category: string }, technique: { __typename?: 'Technique', id: string, name: string, category: string, description: string, executionCues: Array<string> }, reaction?: { __typename?: 'Reaction', id: string, name: string, category: string, visualCues: Array<string>, tactileCues: Array<string> } | null, prerequisites: Array<{ __typename?: 'Prerequisite', id: string, name: string, description: string }> }> } | null };

export type NeighborhoodQueryVariables = Exact<{
  stateId: Scalars['ID']['input'];
  depth: Scalars['Int']['input'];
  category?: InputMaybe<Scalars['String']['input']>;
  direction: Scalars['String']['input'];
}>;


export type NeighborhoodQuery = { __typename?: 'Query', graphNeighborhood: { __typename?: 'GraphNeighborhood', states: Array<{ __typename?: 'State', id: string, name: string, perspective: string, category: string }>, transitions: Array<{ __typename?: 'NeighborhoodTransition', transition: { __typename?: 'Transition', id: string, source: { __typename?: 'State', id: string, name: string }, destination: { __typename?: 'State', id: string, name: string }, technique: { __typename?: 'Technique', id: string, name: string, category: string }, reaction?: { __typename?: 'Reaction', id: string, name: string } | null } }> } };

export type FindRoutesQueryVariables = Exact<{
  from: Scalars['ID']['input'];
  to: Scalars['ID']['input'];
  maxDepth: Scalars['Int']['input'];
  maxResults: Scalars['Int']['input'];
  avoidInversion: Scalars['Boolean']['input'];
}>;


export type FindRoutesQuery = { __typename?: 'Query', findPaths: { __typename?: 'PathResult', truncated: boolean, paths: Array<{ __typename?: 'Path', states: Array<{ __typename?: 'State', id: string, name: string }>, transitions: Array<{ __typename?: 'Transition', id: string, technique: { __typename?: 'Technique', name: string }, reaction?: { __typename?: 'Reaction', name: string } | null }> }> } };
