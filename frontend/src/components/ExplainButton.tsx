import { useState } from 'react'
import { ApiError, requestExplanation } from '../api/client'
import type { ExplainContextType } from '../api/types'
import { Button } from './Button'

interface ExplainButtonProps {
  lessonId: number
  contextType: ExplainContextType
  prompt: string
  userAnswer?: string
  correctAnswer?: string
  questionId?: number
}

export function ExplainButton({
  lessonId,
  contextType,
  prompt,
  userAnswer,
  correctAnswer,
  questionId,
}: ExplainButtonProps) {
  const [explanation, setExplanation] = useState<string | null>(null)
  const [cached, setCached] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleExplain() {
    setLoading(true)
    setError(null)
    try {
      const response = await requestExplanation({
        context_type: contextType,
        lesson_id: lessonId,
        prompt,
        user_answer: userAnswer,
        correct_answer: correctAnswer,
        question_id: questionId,
      })
      setExplanation(response.explanation)
      setCached(response.cached)
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError(
          'AI explanations are unavailable. Start Ollama (`ollama serve`) and ensure the model from .env is pulled.',
        )
      } else if (err instanceof ApiError && err.status === 429) {
        setError('Too many explanation requests. Please try again later.')
      } else {
        setError(err instanceof Error ? err.message : 'Could not load explanation.')
      }
      setExplanation(null)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="explain-block">
      <Button variant="explain" onClick={handleExplain} disabled={loading}>
        {loading ? 'Explaining…' : 'Explain'}
      </Button>
      {error ? (
        <p className="explain-error" role="alert">
          {error}
        </p>
      ) : null}
      {explanation ? (
        <div className="explain-result">
          {cached ? <p className="explain-meta">Cached explanation</p> : null}
          <p>{explanation}</p>
        </div>
      ) : null}
    </div>
  )
}
