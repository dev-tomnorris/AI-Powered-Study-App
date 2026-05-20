import { Link, type LinkProps } from 'react-router-dom'

export type ButtonVariant = 'default' | 'primary' | 'link' | 'danger' | 'ghost' | 'explain'

const variantClass: Record<ButtonVariant, string> = {
  default: 'btn',
  primary: 'btn btn-primary',
  link: 'btn btn-link',
  danger: 'btn btn-danger',
  ghost: 'btn btn-ghost',
  explain: 'btn btn-explain',
}

function joinClass(variant: ButtonVariant, className?: string) {
  return className ? `${variantClass[variant]} ${className}` : variantClass[variant]
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
}

export function Button({ variant = 'default', className, type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={joinClass(variant, className)} {...props} />
}

interface ButtonLinkProps extends LinkProps {
  variant?: Extract<ButtonVariant, 'link' | 'primary'>
}

export function ButtonLink({ variant = 'link', className, ...props }: ButtonLinkProps) {
  return <Link className={joinClass(variant, className)} {...props} />
}
