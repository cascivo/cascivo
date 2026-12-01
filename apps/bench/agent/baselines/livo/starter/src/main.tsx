import { createRouter, render, Router } from '@cascivo/livo'
import { routes } from './routes'

const root = document.getElementById('root')
if (root === null) throw new Error('no #root')
render(() => <Router router={createRouter(routes)} />, root)
