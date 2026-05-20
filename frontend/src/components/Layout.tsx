import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface LayoutProps {
  title: string
  backTo?: { label: string; path: string }
  children: ReactNode
}

export function Layout({ title, backTo, children }: LayoutProps) {
  return (
    <div className="layout">
      <header className="layout-header">
        <p className="layout-brand">
          <Link to="/">AI Study App</Link>
        </p>
        {backTo ? (
          <Link className="layout-back" to={backTo.path}>
            ← {backTo.label}
          </Link>
        ) : null}
        <h1>{title}</h1>
      </header>
      <div className="layout-content">{children}</div>
    </div>
  )
}
