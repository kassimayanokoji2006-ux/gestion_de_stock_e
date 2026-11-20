import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Proprietes = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'small' | 'medium'
  icon?: ReactNode
}

export default function Bouton({
  variant = 'primary',
  size = 'medium',
  icon,
  className = '',
  children,
  ...props
}: Proprietes) {
  const variantesCompatibles = {
    primary: 'principal',
    secondary: 'secondaire',
    ghost: 'fantome',
    danger: 'alerte',
  }
  const taillesCompatibles = {
    small: 'petit',
    medium: 'moyen',
  }

  return (
    <button className={`button button--${variant} button--${variantesCompatibles[variant]} button--${size} button--${taillesCompatibles[size]} ${className}`.trim()} {...props}>
      {icon}
      <span>{children}</span>
    </button>
  )
}
