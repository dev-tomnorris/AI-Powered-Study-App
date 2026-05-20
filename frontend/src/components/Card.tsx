import { Link, type LinkProps } from 'react-router-dom'
import type { ReactNode } from 'react'

interface CardLinkProps extends LinkProps {
  children: ReactNode
  showChevron?: boolean
}

export function CardLink({ className, children, showChevron = true, ...props }: CardLinkProps) {
  const classes = className ? `card-link ${className}` : 'card-link'
  return (
    <Link className={classes} {...props}>
      <span className="card-link-body">{children}</span>
      {showChevron ? <span className="card-link-chevron" aria-hidden="true">→</span> : null}
    </Link>
  )
}
