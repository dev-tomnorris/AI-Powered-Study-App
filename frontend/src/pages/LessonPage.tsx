import { Link, useParams } from 'react-router-dom'
import {
  getFlashcardSessionStats,
  getLesson,
  getLessonFlashcards,
  getLessonQuizzes,
  getTopic,
} from '../api/client'
import type { FlashcardSessionStats } from '../api/types'
import type { Flashcard, Lesson, Quiz, Topic } from '../api/types'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

interface LessonPageData {
  lesson: Lesson
  topic: Topic
  flashcards: Flashcard[]
  quizzes: Quiz[]
  sessionStats: FlashcardSessionStats
}

async function loadLessonPage(lessonId: number): Promise<LessonPageData> {
  const lesson = await getLesson(lessonId)
  const [flashcards, quizzes, topic, sessionStats] = await Promise.all([
    getLessonFlashcards(lessonId),
    getLessonQuizzes(lessonId),
    getTopic(lesson.topic_id),
    getFlashcardSessionStats(lessonId),
  ])
  return { lesson, flashcards, quizzes, topic, sessionStats }
}

export function LessonPage() {
  const { lessonId } = useParams<{ lessonId: string }>()
  const id = Number(lessonId)

  const state = useAsync(
    () =>
      Number.isFinite(id)
        ? loadLessonPage(id)
        : Promise.reject(new Error('Invalid lesson id')),
    [id],
  )

  const data = state.status === 'success' ? state.data : null

  return (
    <Layout
      title={data?.lesson.title ?? 'Lesson'}
      backTo={
        data?.topic
          ? { label: data.topic.title, path: `/topics/${data.topic.id}` }
          : { label: 'All topics', path: '/' }
      }
    >
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {data ? (
        <>
          <p className="page-actions">
            <Link className="btn-link" to={`/lessons/${id}/edit`}>
              Edit flashcards &amp; quizzes
            </Link>
          </p>
          <article className="lesson-body">
            <pre className="lesson-markdown">{data.lesson.body_markdown}</pre>
          </article>

          {data.sessionStats.has_session ? (
            <p className="session-stats">
              Last flashcard session: {data.sessionStats.correct} / {data.sessionStats.total}{' '}
              correct
            </p>
          ) : null}

          <section className="section">
            <h2>Study modes</h2>
            <ul className="study-links">
              <li>
                {data.flashcards.length > 0 ? (
                  <Link className="study-link" to={`/lessons/${id}/flashcards/study`}>
                    Study flashcards ({data.flashcards.length})
                  </Link>
                ) : (
                  <span className="study-link study-link-disabled" aria-disabled="true">
                    Study flashcards (add cards first)
                  </span>
                )}
              </li>
              <li>
                {data.quizzes.length > 0 ? (
                  <span className="study-link-group">
                    {data.quizzes.map((quiz) => (
                      <Link
                        key={quiz.id}
                        className="study-link"
                        to={`/lessons/${id}/quizzes/${quiz.id}`}
                      >
                        {quiz.title}
                      </Link>
                    ))}
                  </span>
                ) : (
                  <span className="study-link study-link-disabled" aria-disabled="true">
                    Quiz (add a quiz first)
                  </span>
                )}
              </li>
            </ul>
          </section>

          <section className="section">
            <h2>Flashcards</h2>
            {data.flashcards.length === 0 ? (
              <StatusMessage variant="empty" message="No flashcards for this lesson." />
            ) : (
              <ul className="preview-list">
                {data.flashcards.map((card) => (
                  <li key={card.id}>
                    <strong>{card.front}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section">
            <h2>Quizzes</h2>
            {data.quizzes.length === 0 ? (
              <StatusMessage variant="empty" message="No quizzes for this lesson." />
            ) : (
              <ul className="preview-list">
                {data.quizzes.map((quiz) => (
                  <li key={quiz.id}>{quiz.title}</li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </Layout>
  )
}
