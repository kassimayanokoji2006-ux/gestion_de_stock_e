import { ArrowRight, Archive, Info } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../contextes/utiliserApplication'
import { estDemoMode } from '../../services/api'
import Bouton from '../../composants/commun/Bouton'
import './Connexion.css'

export default function Connexion() {
  const { signedIn, signInDemo } = useApp()

  if (signedIn) return <Navigate to="/" replace />

  return (
    <main className="login-page">
      <section className="login-showcase" aria-label="Présentation de StockManager">
        <a className="login-brand" href="/" aria-label="StockManager, accueil">
          <span className="login-brand-mark"><Archive aria-hidden="true" /></span>
          <span>stock<strong>manager</strong></span>
        </a>
        <div className="login-copy">
          <span className="login-eyebrow"><span /> PILOTAGE COMMERCIAL</span>
          <h1>Votre activité,<br /><span>enfin maîtrisée.</span></h1>
          <p>Ventes, stock et trésorerie réunis dans un espace de gestion simple, pensé pour votre quotidien.</p>
        </div>
        <div className="login-preview" aria-hidden="true">
          <div className="login-preview-top"><span><i /> Vue d’ensemble</span><span>Cette semaine</span></div>
          <div className="login-preview-metrics">
            <div><small>Chiffre d’affaires</small><strong>12,8 M <em>Ar</em></strong><span className="login-preview-growth">↗ Activité en cours</span></div>
            <div className="login-preview-chart"><i /><i /><i /><i /><i /><i /><i /></div>
          </div>
          <div className="login-preview-bottom"><span><i /> Gestion centralisée</span><span><i /> Données par magasin</span></div>
        </div>
        <footer className="login-footer"><span>© 2026 StockManager</span><span>Conçu pour les entreprises malgaches</span></footer>
      </section>
      <section className="login-form-panel" aria-label="Accès à la démonstration">
        <div className="login-form-card">
          <div className="login-mobile-brand"><span className="login-brand-mark"><Archive aria-hidden="true" /></span> stock<strong>manager</strong></div>
          <span className="login-eyebrow">ESPACE DE DÉMONSTRATION</span>
          <h2>Découvrez StockManager</h2>
          <p className="login-description">
            {estDemoMode
              ? 'Le serveur métier n’est pas connecté. Parcourez les écrans avec des données d’exemple.'
              : 'L’authentification n’est pas encore intégrée. Explorez les écrans avec un compte de démonstration.'}
          </p>
          <div className="login-notice" role="note">
            Les données sont fictives. Les opérations effectuées restent dans cette session et ne sont pas envoyées au serveur.
          </div>
          <Bouton className="login-submit" icon={<ArrowRight aria-hidden="true" />} onClick={signInDemo}>Ouvrir la démonstration</Bouton>
          <div className="login-security"><Info aria-hidden="true" /><span>Aucun identifiant réel n’est demandé ni vérifié.</span></div>
        </div>
      </section>
    </main>
  )
}
