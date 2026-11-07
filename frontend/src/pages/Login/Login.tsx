import { ArrowRight, Archive, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useState, type FormEvent } from 'react'
import { useApp } from '../../contexts/useApp'
import Button from '../../components/common/Button'
import './Login.css'

export default function Login() {
  const { signedIn, signInDemo } = useApp()
  const [passwordVisible, setPasswordVisible] = useState(false)

  if (signedIn) return <Navigate to="/" replace />

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    signInDemo()
  }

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
      <section className="login-form-panel" aria-label="Connexion à votre compte">
        <div className="login-form-card">
          <div className="login-mobile-brand"><span className="login-brand-mark"><Archive aria-hidden="true" /></span> stock<strong>manager</strong></div>
          <span className="login-eyebrow">VOTRE ESPACE</span>
          <h2>Ravi de vous revoir</h2>
          <p className="login-description">Connectez-vous pour retrouver votre espace de gestion.</p>
          <form className="login-form" noValidate onSubmit={handleSubmit}>
            <label className="login-field">
              <span>Adresse e-mail</span>
              <span className="login-input-wrap"><Mail aria-hidden="true" /><input name="email" type="email" placeholder="nom@entreprise.mg" autoComplete="email" /></span>
            </label>
            <label className="login-field">
              <span>Mot de passe</span>
              <span className="login-input-wrap"><LockKeyhole aria-hidden="true" /><input name="password" type={passwordVisible ? 'text' : 'password'} placeholder="Saisissez votre mot de passe" autoComplete="current-password" /><button className="login-password-toggle" type="button" aria-label={passwordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button></span>
            </label>
            <div className="login-form-options"><label><input type="checkbox" name="remember" /><span>Se souvenir de moi</span></label><span>Besoin d’aide ? Contactez votre administrateur</span></div>
            <Button className="login-submit" type="submit" icon={<ArrowRight aria-hidden="true" />}>Se connecter</Button>
          </form>
          <div className="login-security"><ShieldCheck aria-hidden="true" /><span>Accès direct à votre espace de gestion</span></div>
          <p className="login-setup-note">Mode démonstration : les identifiants saisis ne sont pas vérifiés.</p>
        </div>
      </section>
    </main>
  )
}
