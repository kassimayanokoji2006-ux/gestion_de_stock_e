import { ArrowRight, Archive } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../../contexts/useApp'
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
        <div className="login-footer">© 2026 StockManager · Madagascar</div>
      </section>
      <section className="login-form-panel">
        <div className="login-form-card">
          <div className="login-mobile-brand">STOCKMANAGER</div>
          <span className="login-eyebrow">Espace de gestion</span>
          <h2>Bienvenue dans votre espace</h2>
          <p className="login-description">Cliquez sur le bouton ci-dessous pour accéder à StockManager.</p>
          <Button className="login-submit" icon={<ArrowRight />} onClick={signInDemo}>Connexion</Button>
          <small className="login-security">Accès direct — aucun e-mail ni mot de passe requis.</small>
        </div>
      </section>
    </main>
  )
}
