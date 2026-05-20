interface StatusMessageProps {
  variant: 'loading' | 'error' | 'empty'
  message?: string
}

export function StatusMessage({ variant, message }: StatusMessageProps) {
  if (variant === 'loading') {
    return (
      <div className="status status-loading" role="status" aria-live="polite">
        <span className="status-spinner" aria-hidden="true" />
        <span>{message ?? 'Loading…'}</span>
      </div>
    )
  }

  if (variant === 'error') {
    return (
      <p className="status status-error" role="alert">
        {message ?? 'Failed to load data. Is the API running?'}
      </p>
    )
  }

  return (
    <p className="status status-empty">{message ?? 'Nothing here yet.'}</p>
  )
}
