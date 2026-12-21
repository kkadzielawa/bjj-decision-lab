import React from 'react'
import ReactDOM from 'react-dom/client'
import { ApolloClient, ApolloProvider, InMemoryCache, HttpLink } from '@apollo/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import './styles.css'

const client = new ApolloClient({ link: new HttpLink({ uri: import.meta.env.VITE_GRAPHQL_URL ?? 'http://localhost:8000/graphql' }), cache: new InMemoryCache() })

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><ApolloProvider client={client}><BrowserRouter><App /></BrowserRouter></ApolloProvider></React.StrictMode>,
)
