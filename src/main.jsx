import { createRoot, hydrateRoot } from 'react-dom/client'
import './style.css'
import App from './App.jsx'

const el = document.getElementById('root')
if (el.firstElementChild) hydrateRoot(el, <App />); else createRoot(el).render(<App />)
