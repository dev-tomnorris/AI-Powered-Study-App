import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  ApiError,
  createFlashcard,
  createQuiz,
  createQuizQuestion,
  deleteFlashcard,
  deleteQuiz,
  deleteQuizQuestion,
  generateFromMarkdown,
  getLesson,
  getLessonFlashcards,
  getLessonQuizzes,
  getQuizQuestions,
  getTopic,
  optionsFromLines,
} from '../api/client'
import type {
  Flashcard,
  GeneratedStudyItems,
  Quiz,
  QuizQuestion,
  QuizQuestionType,
} from '../api/types'
import { Button } from '../components/Button'
import { ContentForm, FormField } from '../components/ContentForm'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

interface EditorData {
  lessonTitle: string
  lessonBodyMarkdown: string
  topicTitle: string
  topicId: number
  flashcards: Flashcard[]
  quizzes: Quiz[]
  questionsByQuiz: Record<number, QuizQuestion[]>
}

async function loadEditor(lessonId: number): Promise<EditorData> {
  const lesson = await getLesson(lessonId)
  const [topic, flashcards, quizzes] = await Promise.all([
    getTopic(lesson.topic_id),
    getLessonFlashcards(lessonId),
    getLessonQuizzes(lessonId),
  ])
  const questionsEntries = await Promise.all(
    quizzes.map(async (quiz) => [quiz.id, await getQuizQuestions(quiz.id)] as const),
  )
  return {
    lessonTitle: lesson.title,
    lessonBodyMarkdown: lesson.body_markdown,
    topicTitle: topic.title,
    topicId: topic.id,
    flashcards,
    quizzes,
    questionsByQuiz: Object.fromEntries(questionsEntries),
  }
}

export function ContentEditorPage() {
  const { lessonId } = useParams<{ lessonId: string }>()
  const location = useLocation()
  const id = Number(lessonId)
  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => setReloadKey((value) => value + 1), [])

  const state = useAsync(
    () =>
      Number.isFinite(id)
        ? loadEditor(id)
        : Promise.reject(new Error('Invalid lesson id')),
    [id, reloadKey],
  )

  const data = state.status === 'success' ? state.data : null

  useEffect(() => {
    if (data && location.hash === '#generate-from-notes') {
      document.getElementById('generate-from-notes')?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [data, location.hash])

  return (
    <Layout
      wide
      title={data ? `Edit: ${data.lessonTitle}` : 'Edit content'}
      backTo={
        data
          ? { label: data.lessonTitle, path: `/lessons/${id}` }
          : { label: 'All topics', path: '/' }
      }
    >
      {state.status === 'loading' ? <StatusMessage variant="loading" /> : null}
      {state.status === 'error' ? (
        <StatusMessage variant="error" message={state.message} />
      ) : null}
      {data ? (
        <>
          <p className="editor-context">
            Topic: <Link to={`/topics/${data.topicId}`}>{data.topicTitle}</Link>
          </p>

          <GenerateFromLessonSection
            lessonId={id}
            lessonBodyMarkdown={data.lessonBodyMarkdown}
            onSaved={reload}
          />

          <section className="section section-admin">
            <h2 className="section-heading">
              Flashcards
              {data.flashcards.length > 0 ? (
                <span className="section-count">{data.flashcards.length}</span>
              ) : null}
            </h2>
            <AddFlashcardForm lessonId={id} onSaved={reload} />
            {data.flashcards.length === 0 ? (
              <StatusMessage variant="empty" message="No flashcards yet. Add one above." />
            ) : (
              <ul className="manage-list">
                {data.flashcards.map((card) => (
                  <li key={card.id} className="manage-item">
                    <div className="manage-item-content">
                      <span className="manage-item-front">{card.front}</span>
                      <span className="manage-item-back">{card.back}</span>
                    </div>
                    <div className="manage-item-actions">
                      <Button
                        type="button"
                        variant="danger"
                        onClick={async () => {
                          await deleteFlashcard(card.id)
                          reload()
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section section-admin">
            <h2 className="section-heading">
              Quizzes
              {data.quizzes.length > 0 ? (
                <span className="section-count">{data.quizzes.length}</span>
              ) : null}
            </h2>
            <AddQuizForm lessonId={id} onSaved={reload} />
            {data.quizzes.length === 0 ? (
              <StatusMessage variant="empty" message="No quizzes yet. Create one above." />
            ) : null}
            {data.quizzes.map((quiz) => (
              <div key={quiz.id} className="manage-group">
                <div className="manage-group-header">
                  <h3 className="manage-group-title">{quiz.title}</h3>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={async () => {
                      await deleteQuiz(quiz.id)
                      reload()
                    }}
                  >
                    Delete quiz
                  </Button>
                </div>
                <AddQuizQuestionForm quizId={quiz.id} onSaved={reload} />
                {(data.questionsByQuiz[quiz.id] ?? []).length === 0 ? (
                  <StatusMessage variant="empty" message="No questions in this quiz yet." />
                ) : (
                  <ul className="manage-list">
                    {(data.questionsByQuiz[quiz.id] ?? []).map((question) => (
                      <li key={question.id} className="manage-item">
                        <div className="manage-item-content">
                          <span className="manage-item-type">{formatQuestionType(question.type)}</span>
                          <span className="manage-item-front">{question.prompt}</span>
                        </div>
                        <div className="manage-item-actions">
                          <Button
                            type="button"
                            variant="danger"
                            onClick={async () => {
                              await deleteQuizQuestion(question.id)
                              reload()
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </section>
        </>
      ) : null}
    </Layout>
  )
}

function formatQuestionType(type: QuizQuestionType): string {
  return type === 'multiple_choice' ? 'Multiple choice' : 'Short answer'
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

function GenerateFromLessonSection({
  lessonId,
  lessonBodyMarkdown,
  onSaved,
}: {
  lessonId: number
  lessonBodyMarkdown: string
  onSaved: () => void
}) {
  const [draft, setDraft] = useState<GeneratedStudyItems | null>(null)
  const [sourceMarkdown, setSourceMarkdown] = useState('')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const hasLessonNotes = Boolean(lessonBodyMarkdown.trim())

  function resetDraft() {
    setDraft(null)
    setSourceMarkdown('')
    setError(null)
    setSaveMessage(null)
  }

  function updateDraft(updater: (current: GeneratedStudyItems) => GeneratedStudyItems) {
    setDraft((current) => (current ? updater(current) : current))
  }

  async function handleGenerate() {
    if (!hasLessonNotes) return
    setGenerating(true)
    setError(null)
    setSaveMessage(null)
    try {
      const response = await generateFromMarkdown({ lesson_id: lessonId })
      setSourceMarkdown(response.source_markdown)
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

  async function handleSave() {
    if (!draft) return
    setSaving(true)
    setError(null)
    setSaveMessage(null)
    try {
      for (const card of draft.flashcards) {
        await createFlashcard(lessonId, {
          front: card.front.trim(),
          back: card.back.trim(),
        })
      }

      for (const quiz of draft.quizzes) {
        const savedQuiz = await createQuiz(lessonId, { title: quiz.title.trim() })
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

      setSaveMessage('Generated items added to this lesson.')
      resetDraft()
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save generated items')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      id="generate-from-notes"
      className="section section-admin generate-from-lesson"
    >
      <h2 className="section-heading">Generate from lesson notes</h2>
      <p className="editor-generate-intro">
        Create flashcards and quiz questions from this lesson&apos;s markdown notes. New items are
        appended — existing content is not removed.
      </p>

      {!hasLessonNotes ? (
        <StatusMessage
          variant="empty"
          message="This lesson has no markdown notes yet. Add lesson content before generating study items."
        />
      ) : (
        <>
          <div className="generate-from-lesson-actions">
            <Button
              type="button"
              variant="primary"
              disabled={generating || Boolean(draft)}
              onClick={handleGenerate}
            >
              {generating ? 'Generating…' : 'Generate from lesson notes'}
            </Button>
          </div>
        </>
      )}

      {error ? <StatusMessage variant="error" message={error} /> : null}
      {saveMessage ? <p className="generate-save-message">{saveMessage}</p> : null}

      {draft ? (
        <div className="generate-preview-panel editor-generate-preview">
          <h3 className="generate-section-heading">Preview generated items</h3>
          <FormField label="Source markdown (read-only)">
            <pre className="generate-source-markdown">{sourceMarkdown}</pre>
          </FormField>

          <div className="generate-section">
            <h3 className="generate-section-heading">
              Flashcards
              <span className="section-count">{draft.flashcards.length}</span>
            </h3>
            {draft.flashcards.length === 0 ? (
              <StatusMessage variant="empty" message="No flashcards in this draft." />
            ) : (
              <div className="generate-table-wrap">
                <table className="generate-table">
                  <thead>
                    <tr>
                      <th>Front</th>
                      <th>Back</th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.flashcards.map((card, index) => (
                      <tr key={index}>
                        <td>
                          <input
                            value={card.front}
                            onChange={(e) =>
                              updateDraft((d) => {
                                const flashcards = [...d.flashcards]
                                flashcards[index] = {
                                  ...flashcards[index],
                                  front: e.target.value,
                                }
                                return { ...d, flashcards }
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            value={card.back}
                            onChange={(e) =>
                              updateDraft((d) => {
                                const flashcards = [...d.flashcards]
                                flashcards[index] = {
                                  ...flashcards[index],
                                  back: e.target.value,
                                }
                                return { ...d, flashcards }
                              })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {draft.quizzes.map((quiz, quizIndex) => (
            <div key={quizIndex} className="generate-section manage-group">
              <FormField label="Quiz title">
                <input
                  value={quiz.title}
                  onChange={(e) =>
                    updateDraft((d) => {
                      const quizzes = [...d.quizzes]
                      quizzes[quizIndex] = { ...quizzes[quizIndex], title: e.target.value }
                      return { ...d, quizzes }
                    })
                  }
                />
              </FormField>
              <h3 className="generate-section-heading">
                Quiz questions
                <span className="section-count">{quiz.questions.length}</span>
              </h3>
              {quiz.questions.length === 0 ? (
                <StatusMessage variant="empty" message="No questions in this quiz draft." />
              ) : (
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
                                  const quizzes = [...d.quizzes]
                                  const questions = [...quizzes[quizIndex].questions]
                                  questions[questionIndex] = {
                                    ...questions[questionIndex],
                                    prompt: e.target.value,
                                  }
                                  quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                  return { ...d, quizzes }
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
                                    const quizzes = [...d.quizzes]
                                    const questions = [...quizzes[quizIndex].questions]
                                    questions[questionIndex] = {
                                      ...questions[questionIndex],
                                      options_json: optionsFromLines(e.target.value),
                                    }
                                    quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                    return { ...d, quizzes }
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
                                  const quizzes = [...d.quizzes]
                                  const questions = [...quizzes[quizIndex].questions]
                                  questions[questionIndex] = {
                                    ...questions[questionIndex],
                                    correct_answer: e.target.value,
                                  }
                                  quizzes[quizIndex] = { ...quizzes[quizIndex], questions }
                                  return { ...d, quizzes }
                                })
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}

          <div className="generate-actions">
            <Button type="button" variant="primary" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Add to lesson'}
            </Button>
            <Button type="button" variant="ghost" onClick={resetDraft} disabled={saving}>
              Discard draft
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function AddFlashcardForm({
  lessonId,
  onSaved,
}: {
  lessonId: number
  onSaved: () => void
}) {
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')

  return (
    <ContentForm
      title="Add flashcard"
      submitLabel="Add flashcard"
      onSuccess={() => {
        setFront('')
        setBack('')
        onSaved()
      }}
      onSubmit={async () => {
        await createFlashcard(lessonId, { front: front.trim(), back: back.trim() })
      }}
    >
      <FormField label="Front">
        <input required value={front} onChange={(e) => setFront(e.target.value)} />
      </FormField>
      <FormField label="Back">
        <textarea required rows={2} value={back} onChange={(e) => setBack(e.target.value)} />
      </FormField>
    </ContentForm>
  )
}

function AddQuizForm({ lessonId, onSaved }: { lessonId: number; onSaved: () => void }) {
  const [title, setTitle] = useState('')

  return (
    <ContentForm
      title="Add quiz"
      submitLabel="Create quiz"
      onSuccess={() => {
        setTitle('')
        onSaved()
      }}
      onSubmit={async () => {
        await createQuiz(lessonId, { title: title.trim() })
      }}
    >
      <FormField label="Quiz title">
        <input required value={title} onChange={(e) => setTitle(e.target.value)} />
      </FormField>
    </ContentForm>
  )
}

function AddQuizQuestionForm({ quizId, onSaved }: { quizId: number; onSaved: () => void }) {
  const [type, setType] = useState<QuizQuestionType>('multiple_choice')
  const [prompt, setPrompt] = useState('')
  const [optionsText, setOptionsText] = useState('')
  const [correctAnswer, setCorrectAnswer] = useState('')
  const [explanation, setExplanation] = useState('')

  return (
    <ContentForm
      title="Add quiz question"
      submitLabel="Add question"
      onSuccess={() => {
        setPrompt('')
        setOptionsText('')
        setCorrectAnswer('')
        setExplanation('')
        onSaved()
      }}
      onSubmit={async () => {
        const payload = {
          type,
          prompt: prompt.trim(),
          correct_answer: correctAnswer.trim(),
          explanation: explanation.trim(),
          options_json:
            type === 'multiple_choice' ? optionsFromLines(optionsText) : null,
        }
        await createQuizQuestion(quizId, payload)
      }}
    >
      <FormField label="Type">
        <select value={type} onChange={(e) => setType(e.target.value as QuizQuestionType)}>
          <option value="multiple_choice">Multiple choice</option>
          <option value="short_answer">Short answer</option>
        </select>
      </FormField>
      <FormField label="Prompt">
        <textarea required rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      </FormField>
      {type === 'multiple_choice' ? (
        <FormField label="Options (one per line, at least 2)">
          <textarea
            required
            rows={4}
            value={optionsText}
            onChange={(e) => setOptionsText(e.target.value)}
          />
        </FormField>
      ) : null}
      <FormField label="Correct answer">
        <input
          required
          value={correctAnswer}
          onChange={(e) => setCorrectAnswer(e.target.value)}
        />
      </FormField>
      <FormField label="Explanation">
        <textarea rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </FormField>
    </ContentForm>
  )
}
