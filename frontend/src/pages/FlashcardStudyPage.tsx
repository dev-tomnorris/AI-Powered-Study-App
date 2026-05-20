import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  getLesson,
  getLessonFlashcards,
  getTopic,
  submitFlashcardAttempt,
} from '../api/client'
import type { Flashcard } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
import { ExplainButton } from '../components/ExplainButton'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

interface StudyPageData {
  lessonTitle: string
  topicId: number
  topicTitle: string
  flashcards: Flashcard[]
}

async function loadStudyPage(lessonId: number): Promise<StudyPageData> {
  const lesson = await getLesson(lessonId)
  const [flashcards, topic] = await Promise.all([
    getLessonFlashcards(lessonId),
    getTopic(lesson.topic_id),
  ])
  return {
    lessonTitle: lesson.title,
    topicId: topic.id,
    topicTitle: topic.title,
    flashcards,
  }
}

export function FlashcardStudyPage() {
  const { lessonId } = useParams<{ lessonId: string }>()
  const id = Number(lessonId)
  const navigate = useNavigate()

  const state = useAsync(
    () =>
      Number.isFinite(id)
        ? loadStudyPage(id)
        : Promise.reject(new Error('Invalid lesson id')),
    [id],
  )

  const data = state.status === 'success' ? state.data : null
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [sessionCorrect, setSessionCorrect] = useState(0)
  const [sessionTotal, setSessionTotal] = useState(0)
  const [complete, setComplete] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const currentCard = data?.flashcards[index]
  const totalCards = data?.flashcards.length ?? 0
  const progressPercent = totalCards > 0 ? Math.round(((index + 1) / totalCards) * 100) : 0

  async function grade(correct: boolean) {
    if (!currentCard) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await submitFlashcardAttempt({ flashcard_id: currentCard.id, correct })
      const nextTotal = sessionTotal + 1
      const nextCorrect = sessionCorrect + (correct ? 1 : 0)
      setSessionTotal(nextTotal)
      setSessionCorrect(nextCorrect)
      setFlipped(false)

      if (data && index + 1 >= data.flashcards.length) {
        setComplete(true)
      } else {
        setIndex((value) => value + 1)
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save attempt')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Layout
      title={data ? `Flashcards: ${data.lessonTitle}` : 'Flashcards'}
      backTo={
        data
          ? { label: data.lessonTitle, path: `/lessons/${id}` }
          : { label: 'All topics', path: '/' }
      }
    >
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {data && data.flashcards.length === 0 ? (
        <StatusMessage variant="empty" message="No flashcards to study in this lesson." />
      ) : null}
      {data && data.flashcards.length > 0 && complete ? (
        <div className="study-complete">
          <div className="study-complete-score" aria-label="Session score">
            <span className="study-complete-value">{sessionCorrect}</span>
            <span className="study-complete-divider">/</span>
            <span className="study-complete-total">{sessionTotal}</span>
          </div>
          <h2 className="study-complete-heading">Session complete</h2>
          <p className="study-complete-summary">
            You got <strong>{sessionCorrect}</strong> of <strong>{sessionTotal}</strong> correct.
          </p>
          <ButtonLink to={`/lessons/${id}`}>Back to lesson</ButtonLink>
        </div>
      ) : null}
      {data && data.flashcards.length > 0 && !complete && currentCard ? (
        <div className="flashcard-study">
          <div className="study-progress-wrap">
            <div
              className="study-progress-bar"
              role="progressbar"
              aria-valuenow={index + 1}
              aria-valuemin={1}
              aria-valuemax={totalCards}
              aria-label={`Card ${index + 1} of ${totalCards}`}
            >
              <div
                className="study-progress-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="study-progress">
              Card {index + 1} of {totalCards}
            </p>
          </div>
          <div className="flashcard-scene">
            <button
              type="button"
              className={`flashcard ${flipped ? 'flashcard-flipped' : ''}`}
              onClick={() => setFlipped((value) => !value)}
              disabled={submitting}
              aria-pressed={flipped}
              aria-label={flipped ? 'Show question' : 'Show answer'}
            >
              <span className="flashcard-inner">
                <span className="flashcard-face flashcard-front">
                  <span className="flashcard-side-label">Question</span>
                  {currentCard.front}
                </span>
                <span className="flashcard-face flashcard-back">
                  <span className="flashcard-side-label">Answer</span>
                  {currentCard.back}
                </span>
              </span>
            </button>
          </div>
          <p className="study-hint">{flipped ? 'Tap to see question' : 'Tap the card to flip'}</p>
          {flipped ? (
            <div className="flashcard-graded">
              <ExplainButton
                lessonId={id}
                contextType="flashcard"
                prompt={currentCard.front}
                correctAnswer={currentCard.back}
              />
              <div className="study-actions">
                <Button
                  variant="primary"
                  className="study-action-know"
                  disabled={submitting}
                  onClick={() => grade(true)}
                >
                  Know
                </Button>
                <Button variant="danger" disabled={submitting} onClick={() => grade(false)}>
                  Again
                </Button>
              </div>
            </div>
          ) : null}
          {submitError ? (
            <p className="form-error" role="alert">
              {submitError}
            </p>
          ) : null}
          <Button variant="ghost" className="study-exit" onClick={() => navigate(`/lessons/${id}`)}>
            End session
          </Button>
        </div>
      ) : null}
    </Layout>
  )
}
