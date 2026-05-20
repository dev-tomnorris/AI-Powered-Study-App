import { useState } from 'react'
import { getTopics } from '../api/client'
import { CardLink } from '../components/Card'
import { Layout } from '../components/Layout'
import { NewTopicForm } from '../components/NewTopicForm'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function TopicsPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const state = useAsync(getTopics, [reloadKey])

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
      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage variant="empty" message="No topics yet. Start the API to load seed data." />
      ) : null}
      {state.status === 'success' && state.data.length > 0 ? (
        <section className="section section-browse">
          <h2 className="section-heading">Your library</h2>
          <ul className="card-list">
            {state.data.map((topic) => (
              <li key={topic.id}>
                <CardLink to={`/topics/${topic.id}`}>
                  <span className="card-title">{topic.title}</span>
                  {topic.description ? (
                    <span className="card-meta">{topic.description}</span>
                  ) : null}
                </CardLink>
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
