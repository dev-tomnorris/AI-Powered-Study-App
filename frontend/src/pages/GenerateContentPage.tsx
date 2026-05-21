import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ApiError,
  createFlashcard,
  createLesson,
  createQuiz,
  createQuizQuestion,
  createTopic,
  generateContent,
  generateFromMarkdown,
  optionsFromLines,
} from '../api/client'
import type { GeneratedDraft } from '../api/types'
import { MAX_MARKDOWN_LENGTH } from '../api/types'
import { Button } from '../components/Button'
import { Layout } from '../components/Layout'
import { FormField } from '../components/ContentForm'
import { StatusMessage } from '../components/StatusMessage'

type GenerateMode = 'topic' | 'markdown'

export function GenerateContentPage() {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<GenerateMode>('topic')
  const [topicFocus, setTopicFocus] = useState('')
  const [markdownText, setMarkdownText] = useState('')
  const [titleHint, setTitleHint] = useState('')
  const [sourceMarkdown, setSourceMarkdown] = useState('')
  const [draft, setDraft] = useState<GeneratedDraft | null>(null)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const lesson = draft?.lessons[0]
  const markdownLength = markdownText.length
  const markdownOverLimit = markdownLength > MAX_MARKDOWN_LENGTH
  const markdownTrimmed = markdownText.trim()
  const canGenerateMarkdown =
    Boolean(markdownTrimmed) && !markdownOverLimit && !generating

  function resetDraftState() {
    setDraft(null)
    setSourceMarkdown('')
    setError(null)
    setSaveMessage(null)
  }

  function switchMode(nextMode: GenerateMode) {
    if (nextMode === mode) return
    setMode(nextMode)
    resetDraftState()
  }

  function handleOllamaError(err: unknown) {
    if (err instanceof ApiError && err.status === 503) {
      setError(
        'Content generation requires Ollama. Start `ollama serve` and pull the model from .env.',
      )
    } else {
      setError(err instanceof Error ? err.message : 'Generation failed')
    }
  }

  async function handleGenerateTopic(event: React.FormEvent) {
    event.preventDefault()
    setGenerating(true)
    setError(null)
    setSaveMessage(null)
    try {
      const response = await generateContent({ topic_focus: topicFocus.trim() })
      setSourceMarkdown('')
      setDraft(response.draft)
    } catch (err) {
      handleOllamaError(err)
    } finally {
      setGenerating(false)
    }
  }

  async function handleGenerateMarkdown(event: React.FormEvent) {
    event.preventDefault()
    if (!canGenerateMarkdown) return
    setGenerating(true)
    setError(null)
    setSaveMessage(null)
    try {
      const response = await generateFromMarkdown({
        body_markdown: markdownTrimmed,
        title_hint: titleHint.trim() || undefined,
      })
      setSourceMarkdown(response.source_markdown)
      setDraft({
        title: response.draft.suggested_title,
        description: '',
        sort_order: 0,
        lessons: [
          {
            title: response.draft.suggested_title,
            body_markdown: response.source_markdown,
            sort_order: 0,
            flashcards: response.draft.flashcards,
            quizzes: response.draft.quizzes,
          },
        ],
      })
    } catch (err) {
      handleOllamaError(err)
    } finally {
      setGenerating(false)
    }
  }

  function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setMarkdownText(String(reader.result ?? ''))
      resetDraftState()
    }
    reader.onerror = () => {
      setError('Could not read the selected file.')
    }
    reader.readAsText(file)
    event.target.value = ''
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
      const lessonBody =
        mode === 'markdown' && sourceMarkdown ? sourceMarkdown : lesson.body_markdown
      const savedLesson = await createLesson(topic.id, {
        title: lesson.title.trim(),
        body_markdown: lessonBody,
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
          {mode === 'topic'
            ? 'Describe a topic focus. Ollama will draft one lesson with flashcards and quiz questions.'
            : 'Upload or paste markdown notes. Ollama will generate flashcards and quiz questions grounded in your source text.'}{' '}
          Review and edit before saving — nothing is written until you confirm.
        </p>
      </div>

      <div className="generate-mode-toggle" role="tablist" aria-label="Generation mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'topic'}
          className={`generate-mode-btn${mode === 'topic' ? ' is-active' : ''}`}
          onClick={() => switchMode('topic')}
        >
          From topic focus
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'markdown'}
          className={`generate-mode-btn${mode === 'markdown' ? ' is-active' : ''}`}
          onClick={() => switchMode('markdown')}
        >
          From markdown
        </button>
      </div>

      {mode === 'topic' ? (
        <form className="content-form" onSubmit={handleGenerateTopic}>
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
      ) : (
        <form className="content-form" onSubmit={handleGenerateMarkdown}>
          <h3 className="content-form-title">Generate from markdown</h3>
          <fieldset className="content-form-fields" disabled={generating}>
            <FormField label="Markdown file">
              <div className="generate-file-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".md,.txt,text/markdown"
                  className="generate-file-input"
                  onChange={handleFileUpload}
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Choose file
                </Button>
              </div>
            </FormField>
            <FormField label="Markdown source">
              <textarea
                required
                rows={10}
                className="generate-lesson-body"
                placeholder="Paste notes here or upload a .md file…"
                value={markdownText}
                onChange={(event) => {
                  setMarkdownText(event.target.value)
                  if (draft) resetDraftState()
                }}
              />
              <p
                className={`generate-char-counter${markdownOverLimit ? ' is-over' : ''}`}
                aria-live="polite"
              >
                {markdownLength.toLocaleString()} / {MAX_MARKDOWN_LENGTH.toLocaleString()} characters
                {markdownOverLimit ? ' — over limit' : ''}
              </p>
            </FormField>
            <FormField label="Title hint (optional)">
              <input
                placeholder="e.g. Python list comprehensions"
                value={titleHint}
                onChange={(event) => setTitleHint(event.target.value)}
              />
            </FormField>
          </fieldset>
          <Button type="submit" variant="primary" disabled={!canGenerateMarkdown}>
            {generating ? 'Generating…' : 'Generate draft'}
          </Button>
        </form>
      )}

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
            {mode === 'markdown' ? (
              <FormField label="Source markdown (read-only)">
                <pre className="generate-source-markdown">{sourceMarkdown}</pre>
              </FormField>
            ) : (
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
            )}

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
                onClick={resetDraftState}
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
