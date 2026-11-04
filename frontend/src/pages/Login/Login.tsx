import { ArrowRight, Archive, ShieldCheck } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../contexts/useApp'
import { isDemoMode } from '../../services/api'
import Button from '../../components/common/Button'
import './Login.css'

export default function Login() {
  const { signedIn, signInDemo } = useApp()
  if (signedIn) return <Navigate to="/" replace />

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-brand">
          <span className="login-brand-mark"><Archive /></span>
          <span>stock<strong>manager</strong></span>
        </div>
        <div className="login-copy">
          <span className="login-eyebrow">Gestion commerciale</span>
          <h1>Une vision claire,<br />un stock maîtrisé.</h1>
          <p>Centralisez vos produits, ventes et magasins dans un espace conçu pour votre activité.</p>
        </div>
        <div className="login-benefits">
          <span><ShieldCheck /> Espace de démonstration isolé</span>
          <span><ShieldCheck /> Données exemples, aucun achat réel</span>
        </div>
        <div className="login-footer">© 2026 StockManager · Madagascar</div>
      </section>
      <section className="login-form-panel">
        <div className="login-form-card">
          <div className="login-mobile-brand">STOCKMANAGER</div>
          <span className="login-eyebrow">Bienvenue</span>
          <h2>Accéder à StockManager</h2>
          <p className="login-description">
            {isDemoMode
              ? 'Le serveur métier n’est pas encore connecté. Parcourez l’application avec des données de démonstration.'
              : 'Ouvrez une session pour accéder à votre espace.'}
          </p>
          <div className="login-demo-callout">
            <strong>Mode démonstration actif</strong>
            <span>Les formulaires et modifications restent locaux à cette session. Aucun compte réel n’est vérifié.</span>
          </div>
          <Button className="login-submit" icon={<ArrowRight />} onClick={signInDemo}>Ouvrir l’espace de démonstration</Button>
          <small className="login-security">Connexion réelle indisponible tant qu’aucune API d’authentification n’est fournie.</small>
        </div>
      </section>
    </main>
  )
}
