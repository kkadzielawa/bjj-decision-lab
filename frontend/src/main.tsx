import React from 'react'
import ReactDOM from 'react-dom/client'
import { ApolloClient, ApolloProvider, InMemoryCache, HttpLink, from } from '@apollo/client'
import { onError } from '@apollo/client/link/error'
import { setContext } from '@apollo/client/link/context'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import { getAuthoringToken, setAuthoringToken } from './features/authoring/session'
import './styles.css'

const authLink = setContext((_, { headers }) => {
  const token = getAuthoringToken()
  return { headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } }
})
const errorLink = onError(({ graphQLErrors }) => {
  if (graphQLErrors?.some((error) => ['UNAUTHENTICATED', 'FORBIDDEN'].includes(String(error.extensions?.code)))) {
    setAuthoringToken(null)
  }
})
const client = new ApolloClient({
  link: from([authLink, errorLink, new HttpLink({ uri: import.meta.env.VITE_GRAPHQL_URL ?? 'http://localhost:8000/graphql' })]),
  cache: new InMemoryCache({
    typePolicies: {
      WorkspaceGraphProjection: { keyFields: false },
      WorkspaceGraphState: { keyFields: false },
      WorkspaceGraphTransition: { keyFields: false },
    },
  }),
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ApolloProvider client={client}><BrowserRouter><App /></BrowserRouter></ApolloProvider></React.StrictMode>,
)
