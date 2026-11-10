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
  return (
    <button className={`button button--${variant} button--${size} ${className}`.trim()} {...props}>
      {icon}
      <span>{children}</span>
    </button>
  )
}
