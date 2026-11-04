import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'small' | 'medium'
  icon?: ReactNode
}

export default function Button({
  variant = 'primary',
  size = 'medium',
  icon,
  className = '',
  children,
  ...props
}: Props) {
  return (
    <button className={`button button--${variant} button--${size} ${className}`.trim()} {...props}>
      {icon}
      <span>{children}</span>
    </button>
  )
}
