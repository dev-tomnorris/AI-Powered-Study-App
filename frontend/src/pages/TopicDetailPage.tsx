import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { deleteTopic, getLessonsByTopic, getTopic } from '../api/client'
import { CardLink } from '../components/Card'
import { Button } from '../components/Button'
import { Layout } from '../components/Layout'
import { NewLessonForm } from '../components/NewLessonForm'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function TopicDetailPage() {
  const navigate = useNavigate()
  const { topicId } = useParams<{ topicId: string }>()
  const id = Number(topicId)
  const [reloadKey, setReloadKey] = useState(0)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const topicState = useAsync(
    () => (Number.isFinite(id) ? getTopic(id) : Promise.reject(new Error('Invalid topic id'))),
    [id],
  )
  const lessonsState = useAsync(
    () =>
      Number.isFinite(id)
        ? getLessonsByTopic(id)
        : Promise.reject(new Error('Invalid topic id')),
    [id, reloadKey],
  )

  const loading = topicState.status === 'loading' || lessonsState.status === 'loading'
  const error =
    topicState.status === 'error'
      ? topicState.message
      : lessonsState.status === 'error'
        ? lessonsState.message
        : null

  const topic = topicState.status === 'success' ? topicState.data : null
  const lessons = lessonsState.status === 'success' ? lessonsState.data : []

  async function handleDeleteTopic() {
    if (!topic || !Number.isFinite(id)) return
    const lessonNote =
      lessons.length === 1
        ? '1 lesson'
        : lessons.length > 1
          ? `${lessons.length} lessons`
          : 'no lessons'
    const confirmed = window.confirm(
      `Delete "${topic.title}" and all content (${lessonNote}, flashcards, quizzes)? This cannot be undone.`,
    )
    if (!confirmed) return

    setDeleting(true)
    setDeleteError(null)
    try {
      await deleteTopic(id)
      navigate('/')
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete topic')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Layout
      title={topic?.title ?? 'Topic'}
      backTo={{ label: 'All topics', path: '/' }}
    >
      {loading ? <StatusMessage variant="loading" /> : null}
      {error ? <StatusMessage variant="error" message={error} /> : null}
      {deleteError ? <StatusMessage variant="error" message={deleteError} /> : null}
      {!loading && !error && topic ? (
        <div className="page-actions">
          <Button type="button" variant="danger" disabled={deleting} onClick={handleDeleteTopic}>
            {deleting ? 'Deleting…' : 'Delete topic'}
          </Button>
        </div>
      ) : null}
      {!loading && !error && topic?.description ? (
        <div className="topic-intro">
          <p className="topic-intro-text">{topic.description}</p>
        </div>
      ) : null}
      {!loading && !error && lessons.length === 0 ? (
        <StatusMessage variant="empty" message="No lessons in this topic yet." />
      ) : null}
      {!loading && !error && lessons.length > 0 ? (
        <section className="section section-browse">
          <h2 className="section-heading">
            Lessons
            <span className="section-count">{lessons.length}</span>
          </h2>
          <ul className="card-list">
            {lessons.map((lesson) => (
              <li key={lesson.id}>
                <CardLink to={`/lessons/${lesson.id}`}>
                  <span className="card-title">{lesson.title}</span>
                </CardLink>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!loading && !error && Number.isFinite(id) ? (
        <section className="section section-form">
          <h2 className="section-heading">Add a lesson</h2>
          <NewLessonForm topicId={id} onCreated={() => setReloadKey((value) => value + 1)} />
        </section>
      ) : null}
    </Layout>
  )
}
