interface StatusMessageProps {
  variant: 'loading' | 'error' | 'empty'
  message?: string
}

export function StatusMessage({ variant, message }: StatusMessageProps) {
  if (variant === 'loading') {
    return <p className="status status-loading">Loading…</p>
  }

  if (variant === 'error') {
    return (
      <p className="status status-error" role="alert">
        {message ?? 'Failed to load data. Is the API running?'}
      </p>
    )
  }

  return <p className="status status-empty">{message ?? 'Nothing here yet.'}</p>
}
