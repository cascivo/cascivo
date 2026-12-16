import '@cascivo/themes/base.css'
import '@cascivo/themes/graphite.css'
import '@cascivo/themes/graphite-dark.css'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { applySchemeFromUrl } from './store'
import './app.css'

applySchemeFromUrl(window.location.search)

const root = document.getElementById('root')
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
