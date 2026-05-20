import { Link } from 'react-router-dom'
import { getWeakAreas } from '../api/client'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function WeakAreasPage() {
  const state = useAsync(getWeakAreas, [])

  return (
    <Layout title="Weak areas" backTo={{ label: 'All topics', path: '/' }}>
      <p className="page-description">
        Lessons flagged when recent quiz scores fall below 70% or you mark flashcards as
        &quot;Again&quot; repeatedly.
      </p>
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage variant="empty" message="No weak areas right now. Keep studying!" />
      ) : null}
      {state.status === 'success' && state.data.length > 0 ? (
        <ul className="weak-area-list">
          {state.data.map((item) => (
            <li key={`${item.topic_id}-${item.lesson_id}`} className="weak-area-card">
              <p className="weak-area-topic">{item.topic_title}</p>
              <h2 className="weak-area-lesson">{item.lesson_title}</h2>
              <ul className="weak-area-reasons">
                {item.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              {item.review_lesson_id ? (
                <Link className="btn-link" to={`/lessons/${item.review_lesson_id}`}>
                  Review lesson
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Layout>
  )
}
