import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { getLessonsByTopic, getTopic } from '../api/client'
import { CardLink } from '../components/Card'
import { Layout } from '../components/Layout'
import { NewLessonForm } from '../components/NewLessonForm'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function TopicDetailPage() {
  const { topicId } = useParams<{ topicId: string }>()
  const id = Number(topicId)
  const [reloadKey, setReloadKey] = useState(0)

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

  return (
    <Layout
      title={topic?.title ?? 'Topic'}
      backTo={{ label: 'All topics', path: '/' }}
    >
      {loading ? <StatusMessage variant="loading" /> : null}
      {error ? <StatusMessage variant="error" message={error} /> : null}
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
