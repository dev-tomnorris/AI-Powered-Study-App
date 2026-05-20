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
import { Button } from '../components/Button'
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
    <Layout wide title="Generate content" backTo={{ label: 'All topics', path: '/' }}>
      <div className="page-hero generate-intro">
        <p className="page-hero-text">
          Describe a topic focus. Ollama will draft one lesson with flashcards and quiz questions.
          Review and edit before saving — nothing is written until you confirm.
        </p>
      </div>

      <form className="content-form" onSubmit={handleGenerate}>
        <h3 className="content-form-title">Generate draft</h3>
        <fieldset className="content-form-fields" disabled={generating}>
          <FormField label="Topic focus">
            <input
              required
              placeholder="e.g. Python list comprehensions"
              value={topicFocus}
              onChange={(event) => setTopicFocus(event.target.value)}
            />
          </FormField>
        </fieldset>
        <Button type="submit" variant="primary" disabled={generating || !topicFocus.trim()}>
          {generating ? 'Generating…' : 'Generate draft'}
        </Button>
      </form>

      {error ? <StatusMessage variant="error" message={error} /> : null}
      {saveMessage ? <p className="generate-save-message">{saveMessage}</p> : null}

      {draft && lesson ? (
        <section className="section section-admin generate-preview">
          <h2 className="section-heading">Preview draft</h2>
          <div className="generate-preview-panel">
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
                className="generate-lesson-body"
                value={lesson.body_markdown}
                onChange={(e) =>
                  updateDraft((d) => ({
                    ...d,
                    lessons: [{ ...d.lessons[0], body_markdown: e.target.value }],
                  }))
                }
              />
            </FormField>

            <div className="generate-section">
              <h3 className="generate-section-heading">
                Flashcards
                <span className="section-count">{lesson.flashcards.length}</span>
              </h3>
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
            </div>

            {lesson.quizzes.map((quiz, quizIndex) => (
              <div key={quizIndex} className="generate-section manage-group">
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
                <h3 className="generate-section-heading">
                  Quiz questions
                  <span className="section-count">{quiz.questions.length}</span>
                </h3>
                <div className="generate-table-wrap">
                  <table className="generate-table generate-table-wide">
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
                          <td>
                            <span className="table-muted">{question.type}</span>
                          </td>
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
              <Button type="button" variant="primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Saving…' : 'Save to library'}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(null)
                  setError(null)
                }}
              >
                Discard draft
              </Button>
            </div>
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
