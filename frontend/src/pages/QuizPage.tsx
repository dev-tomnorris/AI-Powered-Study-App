import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  getLesson,
  getLessonQuizzes,
  getQuizQuestions,
  getTopic,
  submitQuiz,
} from '../api/client'
import type { QuizQuestion, QuizSubmitResponse } from '../api/types'
import { ExplainButton } from '../components/ExplainButton'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

interface QuizPageData {
  lessonTitle: string
  lessonId: number
  topicId: number
  topicTitle: string
  quizTitle: string
  questions: QuizQuestion[]
}

function parseOptions(optionsJson: string | null): string[] {
  if (!optionsJson) return []
  try {
    const parsed = JSON.parse(optionsJson) as unknown
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

async function loadQuizPage(lessonId: number, quizId: number): Promise<QuizPageData> {
  const lesson = await getLesson(lessonId)
  const [topic, questions, quizzes] = await Promise.all([
    getTopic(lesson.topic_id),
    getQuizQuestions(quizId),
    getLessonQuizzes(lessonId),
  ])
  const quiz = quizzes.find((item) => item.id === quizId)
  return {
    lessonTitle: lesson.title,
    lessonId: lesson.id,
    topicId: topic.id,
    topicTitle: topic.title,
    quizTitle: quiz?.title ?? `Quiz #${quizId}`,
    questions,
  }
}

export function QuizPage() {
  const { lessonId, quizId } = useParams<{ lessonId: string; quizId: string }>()
  const lessonNum = Number(lessonId)
  const quizNum = Number(quizId)

  const state = useAsync(
    () =>
      Number.isFinite(lessonNum) && Number.isFinite(quizNum)
        ? loadQuizPage(lessonNum, quizNum)
        : Promise.reject(new Error('Invalid quiz route')),
    [lessonNum, quizNum],
  )

  const data = state.status === 'success' ? state.data : null
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [result, setResult] = useState<QuizSubmitResponse | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  function setAnswer(questionId: number, value: string) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }))
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!data || !Number.isFinite(quizNum)) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const response = await submitQuiz({
        quiz_id: quizNum,
        answers: data.questions.map((question) => ({
          question_id: question.id,
          answer: answers[question.id] ?? '',
        })),
      })
      setResult(response)
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit quiz')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Layout
      title={data ? data.quizTitle : 'Quiz'}
      backTo={
        data
          ? { label: data.lessonTitle, path: `/lessons/${data.lessonId}` }
          : { label: 'All topics', path: '/' }
      }
    >
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {data && data.questions.length === 0 ? (
        <StatusMessage variant="empty" message="This quiz has no questions yet." />
      ) : null}
      {data && data.questions.length > 0 && !result ? (
        <form className="quiz-form" onSubmit={handleSubmit}>
          <p className="page-description">
            {data.topicTitle} → {data.lessonTitle}
          </p>
          {data.questions.map((question, index) => (
            <fieldset key={question.id} className="quiz-question">
              <legend>
                {index + 1}. {question.prompt}
              </legend>
              {question.type === 'multiple_choice' ? (
                <div className="quiz-options">
                  {parseOptions(question.options_json).map((option, optionIndex) => (
                    <label key={optionIndex} className="quiz-option">
                      <input
                        type="radio"
                        name={`q-${question.id}`}
                        value={String(optionIndex)}
                        checked={answers[question.id] === String(optionIndex)}
                        onChange={() => setAnswer(question.id, String(optionIndex))}
                        required
                      />
                      {option}
                    </label>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  className="quiz-text-input"
                  value={answers[question.id] ?? ''}
                  onChange={(event) => setAnswer(question.id, event.target.value)}
                  required
                />
              )}
            </fieldset>
          ))}
          {submitError ? (
            <p className="form-error" role="alert">
              {submitError}
            </p>
          ) : null}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit quiz'}
          </button>
        </form>
      ) : null}
      {result ? (
        <div className="quiz-results">
          <h2>
            Score: {result.correct_count}/{result.total_count} ({result.score_percent}%)
          </h2>
          <ul className="quiz-results-list">
            {result.results.map((item) => {
              const question = data?.questions.find((q) => q.id === item.question_id)
              return (
                <li
                  key={item.question_id}
                  className={item.correct ? 'result-correct' : 'result-wrong'}
                >
                  <strong>{item.correct ? 'Correct' : 'Incorrect'}</strong>
                  {question ? <p className="result-prompt">{question.prompt}</p> : null}
                  {item.explanation ? <p>{item.explanation}</p> : null}
                  {!item.correct ? (
                    <p className="result-answer">Expected: {item.correct_answer}</p>
                  ) : null}
                  {question ? (
                    <ExplainButton
                      lessonId={result.lesson_id}
                      contextType="quiz"
                      prompt={question.prompt}
                      userAnswer={item.user_answer}
                      correctAnswer={item.correct_answer}
                      questionId={item.question_id}
                    />
                  ) : null}
                </li>
              )
            })}
          </ul>
          <p className="quiz-results-actions">
            <Link className="btn-link" to={`/lessons/${result.lesson_id}`}>
              Back to lesson
            </Link>
            <Link className="btn-link" to="/weak-areas">
              View weak areas
            </Link>
          </p>
        </div>
      ) : null}
    </Layout>
  )
}
