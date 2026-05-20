import { useState, type FormEvent, type ReactNode } from 'react'

interface ContentFormProps {
  title: string
  submitLabel: string
  onSubmit: () => Promise<void>
  onSuccess?: () => void
  children: ReactNode
}

export function ContentForm({
  title,
  submitLabel,
  onSubmit,
  onSuccess,
  children,
}: ContentFormProps) {
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await onSubmit()
      onSuccess?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="content-form" onSubmit={handleSubmit}>
      <h3 className="content-form-title">{title}</h3>
      {children}
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={submitting}>
        {submitting ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}

interface FieldProps {
  label: string
  children: ReactNode
}

export function FormField({ label, children }: FieldProps) {
  return (
    <label className="form-field">
      <span>{label}</span>
      {children}
    </label>
  )
}
