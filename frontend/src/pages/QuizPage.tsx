import { useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  getLesson,
  getLessonQuizzes,
  getQuizQuestions,
  getTopic,
  submitQuiz,
} from '../api/client'
import type { QuizQuestion, QuizSubmitResponse } from '../api/types'
import { Button, ButtonLink } from '../components/Button'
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
          <p className="quiz-context">
            <span className="quiz-context-topic">{data.topicTitle}</span>
            <span className="quiz-context-sep" aria-hidden="true">
              →
            </span>
            <span className="quiz-context-lesson">{data.lessonTitle}</span>
          </p>
          {data.questions.map((question, index) => (
            <fieldset key={question.id} className="quiz-question">
              <legend className="quiz-question-prompt">
                <span className="quiz-question-number">{index + 1}</span>
                {question.prompt}
              </legend>
              {question.type === 'multiple_choice' ? (
                <div className="quiz-options" role="radiogroup" aria-label={question.prompt}>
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
                      <span className="quiz-option-text">{option}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <input
                  type="text"
                  className="quiz-text-input"
                  value={answers[question.id] ?? ''}
                  onChange={(event) => setAnswer(question.id, event.target.value)}
                  placeholder="Type your answer"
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
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit quiz'}
          </Button>
        </form>
      ) : null}
      {result ? (
        <div className="quiz-results">
          <div
            className={`quiz-score-card${
              result.score_percent >= 70 ? ' quiz-score-card-pass' : ' quiz-score-card-fail'
            }`}
          >
            <p className="quiz-score-label">Your score</p>
            <p className="quiz-score-value">{result.score_percent}%</p>
            <p className="quiz-score-detail">
              {result.correct_count} of {result.total_count} correct
            </p>
          </div>
          <h2 className="section-heading">Question review</h2>
          <ul className="quiz-results-list">
            {result.results.map((item) => {
              const question = data?.questions.find((q) => q.id === item.question_id)
              return (
                <li
                  key={item.question_id}
                  className={`quiz-result-item ${item.correct ? 'result-correct' : 'result-wrong'}`}
                >
                  <span className={`result-badge ${item.correct ? 'result-badge-correct' : 'result-badge-wrong'}`}>
                    {item.correct ? 'Correct' : 'Incorrect'}
                  </span>
                  {question ? <p className="result-prompt">{question.prompt}</p> : null}
                  {item.explanation ? <p className="result-explanation">{item.explanation}</p> : null}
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
          <div className="quiz-results-actions">
            <ButtonLink to={`/lessons/${result.lesson_id}`}>Back to lesson</ButtonLink>
            <ButtonLink to="/weak-areas">View weak areas</ButtonLink>
          </div>
        </div>
      ) : null}
    </Layout>
  )
}
