import { getWeakAreas } from '../api/client'
import { ButtonLink } from '../components/Button'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

export function WeakAreasPage() {
  const state = useAsync(getWeakAreas, [])

  return (
    <Layout title="Weak areas" backTo={{ label: 'All topics', path: '/' }}>
      <div className="page-hero weak-area-intro">
        <p className="page-hero-text">
          Lessons flagged when recent quiz scores fall below 70% or you mark flashcards as
          &quot;Again&quot; repeatedly. Review these to strengthen your understanding.
        </p>
      </div>
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {state.status === 'success' && state.data.length === 0 ? (
        <StatusMessage variant="empty" message="No weak areas right now. Keep studying!" />
      ) : null}
      {state.status === 'success' && state.data.length > 0 ? (
        <section className="section section-browse">
          <h2 className="section-heading">
            Needs review
            <span className="section-count">{state.data.length}</span>
          </h2>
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
                  <ButtonLink to={`/lessons/${item.review_lesson_id}`}>Review lesson</ButtonLink>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Layout>
  )
}
