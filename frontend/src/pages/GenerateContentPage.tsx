import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ApiError,
  createFlashcard,
  createLesson,
  createQuiz,
  createQuizQuestion,
  createTopic,
  generateContent,
  optionsFromLines,
} from '../api/client'
import type { GeneratedDraft } from '../api/types'
import { Layout } from '../components/Layout'
import { FormField } from '../components/ContentForm'
import { StatusMessage } from '../components/StatusMessage'

export function GenerateContentPage() {
  const navigate = useNavigate()
  const [topicFocus, setTopicFocus] = useState('')
  const [draft, setDraft] = useState<GeneratedDraft | null>(null)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const lesson = draft?.lessons[0]

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault()
    setGenerating(true)
    setError(null)
    setSaveMessage(null)
    try {
      const response = await generateContent({ topic_focus: topicFocus.trim() })
      setDraft(response.draft)
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setError(
          'Content generation requires Ollama. Start `ollama serve` and pull the model from .env.',
        )
      } else {
        setError(err instanceof Error ? err.message : 'Generation failed')
      }
    } finally {
      setGenerating(false)
    }
  }

  function updateDraft(updater: (current: GeneratedDraft) => GeneratedDraft) {
    setDraft((current) => (current ? updater(current) : current))
  }

  async function handleSave() {
    if (!draft || !lesson) return
    setSaving(true)
    setError(null)
    setSaveMessage(null)
    try {
      const topic = await createTopic({
        title: draft.title.trim(),
        description: draft.description.trim(),
        sort_order: draft.sort_order,
      })
      const savedLesson = await createLesson(topic.id, {
        title: lesson.title.trim(),
        body_markdown: lesson.body_markdown,
        sort_order: lesson.sort_order,
      })

      for (const card of lesson.flashcards) {
        await createFlashcard(savedLesson.id, {
          front: card.front.trim(),
          back: card.back.trim(),
        })
      }

      for (const quiz of lesson.quizzes) {
        const savedQuiz = await createQuiz(savedLesson.id, { title: quiz.title.trim() })
        for (const question of quiz.questions) {
          await createQuizQuestion(savedQuiz.id, {
            type: question.type,
            prompt: question.prompt.trim(),
            options_json: question.options_json,
            correct_answer: question.correct_answer.trim(),
            explanation: question.explanation?.trim() ?? '',
          })
        }
      }

      setSaveMessage('Content saved successfully.')
      navigate(`/topics/${topic.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save content')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Layout title="Generate content" backTo={{ label: 'All topics', path: '/' }}>
      <p className="page-description">
        Describe a topic focus. Ollama will draft one lesson with flashcards and quiz questions.
        Review and edit before saving — nothing is written until you confirm.
      </p>

      <form className="content-form" onSubmit={handleGenerate}>
        <FormField label="Topic focus">
          <input
            required
            placeholder="e.g. Python list comprehensions"
            value={topicFocus}
            onChange={(event) => setTopicFocus(event.target.value)}
          />
        </FormField>
        <button type="submit" disabled={generating || !topicFocus.trim()}>
          {generating ? 'Generating…' : 'Generate draft'}
        </button>
      </form>

      {error ? <StatusMessage variant="error" message={error} /> : null}
      {saveMessage ? <p className="session-stats">{saveMessage}</p> : null}

      {draft && lesson ? (
        <section className="section generate-preview">
          <h2>Preview draft</h2>
          <FormField label="Topic title">
            <input
              value={draft.title}
              onChange={(e) =>
                updateDraft((d) => ({ ...d, title: e.target.value }))
              }
            />
          </FormField>
          <FormField label="Topic description">
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) =>
                updateDraft((d) => ({ ...d, description: e.target.value }))
              }
            />
          </FormField>
          <FormField label="Lesson title">
            <input
              value={lesson.title}
              onChange={(e) =>
                updateDraft((d) => ({
                  ...d,
                  lessons: [{ ...d.lessons[0], title: e.target.value }],
                }))
              }
            />
          </FormField>
          <FormField label="Lesson body (markdown)">
            <textarea
              rows={6}
              value={lesson.body_markdown}
              onChange={(e) =>
                updateDraft((d) => ({
                  ...d,
                  lessons: [{ ...d.lessons[0], body_markdown: e.target.value }],
                }))
              }
            />
          </FormField>

          <h3>Flashcards ({lesson.flashcards.length})</h3>
          <div className="generate-table-wrap">
            <table className="generate-table">
              <thead>
                <tr>
                  <th>Front</th>
                  <th>Back</th>
                </tr>
              </thead>
              <tbody>
                {lesson.flashcards.map((card, index) => (
                  <tr key={index}>
                    <td>
                      <input
                        value={card.front}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const cards = [...d.lessons[0].flashcards]
                            cards[index] = { ...cards[index], front: e.target.value }
                            return {
                              ...d,
                              lessons: [{ ...d.lessons[0], flashcards: cards }],
                            }
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        value={card.back}
                        onChange={(e) =>
                          updateDraft((d) => {
                            const cards = [...d.lessons[0].flashcards]
                            cards[index] = { ...cards[index], back: e.target.value }
                            return {
                              ...d,
                              lessons: [{ ...d.lessons[0], flashcards: cards }],
                            }
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {lesson.quizzes.map((quiz, quizIndex) => (
            <div key={quizIndex} className="manage-group">
              <FormField label="Quiz title">
                <input
                  value={quiz.title}
                  onChange={(e) =>
                    updateDraft((d) => {
                      const quizzes = [...d.lessons[0].quizzes]
                      quizzes[quizIndex] = { ...quizzes[quizIndex], title: e.target.value }
                      return { ...d, lessons: [{ ...d.lessons[0], quizzes }] }
                    })
                  }
                />
              </FormField>
              <h3>Quiz questions ({quiz.questions.length})</h3>
              <div className="generate-table-wrap">
                <table className="generate-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Prompt</th>
                      <th>Options / answer</th>
                      <th>Correct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quiz.questions.map((question, questionIndex) => (
                      <tr key={questionIndex}>
                        <td>{question.type}</td>
                        <td>
                          <input
                            value={question.prompt}
                            onChange={(e) =>
                              updateDraft((d) => {
                                const quizzes = [...d.lessons[0].quizzes]
                                const questions = [...quizzes[quizIndex].questions]
                                questions[questionIndex] = {
                                  ...questions[questionIndex],
                                  prompt: e.target.value,
                                }
                                quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                return { ...d, lessons: [{ ...d.lessons[0], quizzes }] }
                              })
                            }
                          />
                        </td>
                        <td>
                          {question.type === 'multiple_choice' ? (
                            <textarea
                              rows={2}
                              value={formatOptionsForEdit(question.options_json)}
                              onChange={(e) =>
                                updateDraft((d) => {
                                  const quizzes = [...d.lessons[0].quizzes]
                                  const questions = [...quizzes[quizIndex].questions]
                                  questions[questionIndex] = {
                                    ...questions[questionIndex],
                                    options_json: optionsFromLines(e.target.value),
                                  }
                                  quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                  return { ...d, lessons: [{ ...d.lessons[0], quizzes }] }
                                })
                              }
                            />
                          ) : (
                            <span className="table-muted">Short answer</span>
                          )}
                        </td>
                        <td>
                          <input
                            value={question.correct_answer}
                            onChange={(e) =>
                              updateDraft((d) => {
                                const quizzes = [...d.lessons[0].quizzes]
                                const questions = [...quizzes[quizIndex].questions]
                                questions[questionIndex] = {
                                  ...questions[questionIndex],
                                  correct_answer: e.target.value,
                                }
                                quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                return { ...d, lessons: [{ ...d.lessons[0], quizzes }] }
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          <div className="generate-actions">
            <button type="button" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save to library'}
            </button>
            <button
              type="button"
              className="study-exit"
              onClick={() => {
                setDraft(null)
                setError(null)
              }}
            >
              Discard draft
            </button>
          </div>
        </section>
      ) : null}
    </Layout>
  )
}

function formatOptionsForEdit(optionsJson: string | null): string {
  if (!optionsJson) return ''
  try {
    const parsed = JSON.parse(optionsJson) as unknown
    if (Array.isArray(parsed)) {
      return parsed.map(String).join('\n')
    }
  } catch {
    return optionsJson
  }
  return optionsJson
}
