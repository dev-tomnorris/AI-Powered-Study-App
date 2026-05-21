import { useState } from 'react'
import { deleteTopic, getTopics } from '../api/client'
import { CardLink } from '../components/Card'
import { Button } from '../components/Button'
import { Layout } from '../components/Layout'
import { NewTopicForm } from '../components/NewTopicForm'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function TopicsPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const state = useAsync(getTopics, [reloadKey])

  async function handleDeleteTopic(topicId: number, title: string) {
    const confirmed = window.confirm(
      `Delete "${title}" and all its lessons, flashcards, and quizzes? This cannot be undone.`,
    )
    if (!confirmed) return

    setDeletingId(topicId)
    setDeleteError(null)
    try {
      await deleteTopic(topicId)
      setReloadKey((value) => value + 1)
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete topic')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Layout title="Topics">
      <div className="page-hero">
        <p className="page-hero-text">
          Browse your study library by topic. Open a lesson to read content, review flashcards,
          and take quizzes.
        </p>
      </div>
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {deleteError ? <StatusMessage variant="error" message={deleteError} /> : null}
      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage variant="empty" message="No topics yet. Start the API to load seed data." />
      ) : null}
      {state.status === 'success' && state.data.length > 0 ? (
        <section className="section section-browse">
          <h2 className="section-heading">Your library</h2>
          <ul className="card-list">
            {state.data.map((topic) => (
              <li key={topic.id} className="topic-list-item">
                <CardLink to={`/topics/${topic.id}`} className="topic-list-link">
                  <span className="card-title">{topic.title}</span>
                  {topic.description ? (
                    <span className="card-meta">{topic.description}</span>
                  ) : null}
                </CardLink>
                <div className="topic-list-actions">
                  <Button
                    type="button"
                    variant="danger"
                    disabled={deletingId === topic.id}
                    onClick={() => handleDeleteTopic(topic.id, topic.title)}
                  >
                    {deletingId === topic.id ? 'Deleting…' : 'Delete'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="section section-form">
        <h2 className="section-heading">Add a topic</h2>
        <NewTopicForm onCreated={() => setReloadKey((value) => value + 1)} />
      </section>
    </Layout>
  )
}
