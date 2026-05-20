import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'

interface LayoutProps {
  title: string
  backTo?: { label: string; path: string }
  wide?: boolean
  children: ReactNode
}

const NAV_ITEMS: Array<{ to: string; label: string; end?: boolean }> = [
  { to: '/', label: 'Topics', end: true },
  { to: '/weak-areas', label: 'Weak areas' },
  { to: '/generate', label: 'Generate' },
]

export function Layout({ title, backTo, wide = false, children }: LayoutProps) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <div className={`layout${wide ? ' layout-wide' : ''}`}>
        <header className="layout-header">
          <div className="layout-header-top">
            <p className="layout-brand">
              <Link to="/">AI Study App</Link>
            </p>
            <nav className="layout-nav" aria-label="Main">
              <ul className="layout-nav-list">
                {NAV_ITEMS.map(({ to, label, end }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      end={end}
                      className={({ isActive }) =>
                        `layout-nav-link${isActive ? ' layout-nav-link-active' : ''}`
                      }
                    >
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          {backTo ? (
            <Link className="layout-back" to={backTo.path}>
              ← {backTo.label}
            </Link>
          ) : null}
          <h1>{title}</h1>
        </header>
        <main id="main-content" className="layout-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </>
  )
}
