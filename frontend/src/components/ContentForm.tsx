import { useState, type FormEvent, type ReactNode } from 'react'
import { Button } from './Button'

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
      <fieldset className="content-form-fields" disabled={submitting}>
        {children}
      </fieldset>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" disabled={submitting}>
        {submitting ? 'Saving…' : submitLabel}
      </Button>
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
      <span className="form-field-label">{label}</span>
      {children}
    </label>
  )
}
