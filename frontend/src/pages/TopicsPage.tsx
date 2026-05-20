import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getTopics } from '../api/client'
import { Layout } from '../components/Layout'
import { NewTopicForm } from '../components/NewTopicForm'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function TopicsPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const state = useAsync(getTopics, [reloadKey])

  return (
    <Layout title="Topics">
      <p className="page-actions">
        <Link className="btn-link" to="/generate">
          Generate content (AI)
        </Link>
        <Link className="btn-link" to="/weak-areas">
          Weak areas dashboard
        </Link>
      </p>
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage variant="empty" message="No topics yet. Start the API to load seed data." />
      ) : null}
      {state.status === 'success' && state.data.length > 0 ? (
        <ul className="card-list">
          {state.data.map((topic) => (
            <li key={topic.id}>
              <Link className="card-link" to={`/topics/${topic.id}`}>
                <span className="card-title">{topic.title}</span>
                {topic.description ? (
                  <span className="card-meta">{topic.description}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      <section className="section">
        <NewTopicForm onCreated={() => setReloadKey((value) => value + 1)} />
      </section>
    </Layout>
  )
}
