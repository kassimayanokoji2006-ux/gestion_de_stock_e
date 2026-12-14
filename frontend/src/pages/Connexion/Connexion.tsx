import { ArrowRight, Archive, Eye, EyeOff, Info } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useState } from 'react'
import { useApp } from '../../contextes/utiliserApplication'
import Bouton from '../../composants/commun/Bouton'
import './Connexion.css'

export default function Connexion() {
  const { signedIn, signIn } = useApp()
  const [motDePasseVisible, setMotDePasseVisible] = useState(false)
  const [connexionEnCours, setConnexionEnCours] = useState(false)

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
            <div><small>Vos données commerciales</small><strong>Ventes · Stocks · Caisse</strong><span className="login-preview-growth">Accès sécurisé à vos magasins</span></div>
          </div>
          <div className="login-preview-bottom"><span><i /> Gestion centralisée</span><span><i /> Données par magasin</span></div>
        </div>
        <footer className="login-footer"><span>© 2026 StockManager</span><span>Conçu pour les entreprises malgaches</span></footer>
      </section>
      <section className="login-form-panel" aria-label="Connexion à StockManager">
        <div className="login-form-card">
          <div className="login-mobile-brand"><span className="login-brand-mark"><Archive aria-hidden="true" /></span> stock<strong>manager</strong></div>
          <span className="login-eyebrow">ESPACE SÉCURISÉ</span>
          <h2>Connectez-vous</h2>
          <p className="login-description">Utilisez les identifiants de votre compte StockManager.</p>
          <form className="login-form" onSubmit={async (event) => {
            event.preventDefault()
            if (connexionEnCours) return
            const form = new FormData(event.currentTarget)
            setConnexionEnCours(true)
            try {
              await signIn(String(form.get('email') ?? ''), String(form.get('password') ?? ''))
            } finally {
              setConnexionEnCours(false)
            }
          }}>
            <label className="login-field">
              <span>Adresse e-mail</span>
              <input type="email" name="email" autoComplete="username" placeholder="nom@exemple.com" required />
            </label>
            <label className="login-field">
              <span>Mot de passe</span>
              <span className="login-password-input">
                <input type={motDePasseVisible ? 'text' : 'password'} name="password" autoComplete="current-password" placeholder="Saisissez un mot de passe" required />
                <button
                  type="button"
                  className="login-password-toggle"
                  aria-label={motDePasseVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  aria-pressed={motDePasseVisible}
                  onClick={() => setMotDePasseVisible((visible) => !visible)}
                >
                  {motDePasseVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </span>
            </label>
            <Bouton type="submit" className="login-submit" icon={<ArrowRight aria-hidden="true" />} disabled={connexionEnCours}>
              {connexionEnCours ? 'Connexion…' : 'Se connecter'}
            </Bouton>
          </form>
          <div className="login-security"><Info aria-hidden="true" /><span>Vos identifiants sont vérifiés par le serveur.</span></div>
        </div>
      </section>
    </main>
  )
}
