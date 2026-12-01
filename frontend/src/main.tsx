import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { FournisseurApplication } from './contextes/ContexteApplication'
import ZoneNotifications from './composants/commun/ToastViewport'
import Application from './Application'
import './styles/reinitialisation.css'
import './styles/variables.css'
import './styles/typographie.css'
import './styles/global.css'
import './styles/utilitaires.css'
import './styles/adaptatif.css'
import './styles/harmonisation.css'
import './styles/theme.css'

document.documentElement.dataset.theme = localStorage.getItem('stockmanager-theme') === 'dark' ? 'dark' : 'light'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <FournisseurApplication>
        <Application />
        <ZoneNotifications />
      </FournisseurApplication>
    </BrowserRouter>
  </StrictMode>,
)
