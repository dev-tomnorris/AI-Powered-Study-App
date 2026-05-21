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
import { ButtonLink } from '../components/Button'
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
          <div className="page-actions">
            <ButtonLink to={`/lessons/${id}/edit`}>Edit flashcards &amp; quizzes</ButtonLink>
            {data.lesson.body_markdown.trim() ? (
              <ButtonLink to={`/lessons/${id}/edit#generate-from-notes`} variant="link">
                Generate flashcards &amp; quiz from these notes
              </ButtonLink>
            ) : null}
          </div>

          <article className="lesson-panel">
            <h2 className="section-heading">Lesson content</h2>
            <pre className="lesson-markdown">{data.lesson.body_markdown}</pre>
          </article>

          {data.sessionStats.has_session ? (
            <p className="session-stats">
              Last flashcard session: {data.sessionStats.correct} / {data.sessionStats.total}{' '}
              correct
            </p>
          ) : null}

          <section className="section section-browse">
            <h2 className="section-heading">Study modes</h2>
            <ul className="study-links">
              <li>
                {data.flashcards.length > 0 ? (
                  <Link className="study-link" to={`/lessons/${id}/flashcards/study`}>
                    <span className="study-link-label">Flashcards</span>
                    <span className="study-link-meta">{data.flashcards.length} cards</span>
                  </Link>
                ) : (
                  <span className="study-link study-link-disabled" aria-disabled="true">
                    <span className="study-link-label">Flashcards</span>
                    <span className="study-link-meta">Add cards first</span>
                  </span>
                )}
              </li>
              <li>
                {data.quizzes.length > 0 ? (
                  <div className="study-link-group">
                    {data.quizzes.map((quiz) => (
                      <Link
                        key={quiz.id}
                        className="study-link"
                        to={`/lessons/${id}/quizzes/${quiz.id}`}
                      >
                        <span className="study-link-label">{quiz.title}</span>
                        <span className="study-link-meta">Take quiz</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="study-link study-link-disabled" aria-disabled="true">
                    <span className="study-link-label">Quiz</span>
                    <span className="study-link-meta">Add a quiz first</span>
                  </span>
                )}
              </li>
            </ul>
          </section>

          <section className="section section-browse">
            <h2 className="section-heading">
              Flashcards
              {data.flashcards.length > 0 ? (
                <span className="section-count">{data.flashcards.length}</span>
              ) : null}
            </h2>
            {data.flashcards.length === 0 ? (
              <StatusMessage variant="empty" message="No flashcards for this lesson." />
            ) : (
              <ul className="browse-preview-list">
                {data.flashcards.map((card) => (
                  <li key={card.id} className="browse-preview-item">
                    <span className="browse-preview-label">{card.front}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section section-browse">
            <h2 className="section-heading">
              Quizzes
              {data.quizzes.length > 0 ? (
                <span className="section-count">{data.quizzes.length}</span>
              ) : null}
            </h2>
            {data.quizzes.length === 0 ? (
              <StatusMessage variant="empty" message="No quizzes for this lesson." />
            ) : (
              <ul className="browse-preview-list">
                {data.quizzes.map((quiz) => (
                  <li key={quiz.id} className="browse-preview-item">
                    <span className="browse-preview-label">{quiz.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </Layout>
  )
}
