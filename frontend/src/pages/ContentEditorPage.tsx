import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  createFlashcard,
  createQuiz,
  createQuizQuestion,
  deleteFlashcard,
  deleteQuiz,
  deleteQuizQuestion,
  getLesson,
  getLessonFlashcards,
  getLessonQuizzes,
  getQuizQuestions,
  getTopic,
  optionsFromLines,
} from '../api/client'
import type { Flashcard, Quiz, QuizQuestion, QuizQuestionType } from '../api/types'
import { ContentForm, FormField } from '../components/ContentForm'
import { Layout } from '../components/Layout'
import { StatusMessage } from '../components/StatusMessage'
import { useAsync } from '../hooks/useAsync'

interface EditorData {
  lessonTitle: string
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
    topicTitle: topic.title,
    topicId: topic.id,
    flashcards,
    quizzes,
    questionsByQuiz: Object.fromEntries(questionsEntries),
  }
}

export function ContentEditorPage() {
  const { lessonId } = useParams<{ lessonId: string }>()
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

  return (
    <Layout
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
          <p className="page-description">
            Topic: <Link to={`/topics/${data.topicId}`}>{data.topicTitle}</Link>
          </p>

          <section className="section">
            <AddFlashcardForm lessonId={id} onSaved={reload} />
            <ul className="manage-list">
              {data.flashcards.map((card) => (
                <li key={card.id}>
                  <span>
                    <strong>{card.front}</strong> → {card.back}
                  </span>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={async () => {
                      await deleteFlashcard(card.id)
                      reload()
                    }}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="section">
            <AddQuizForm lessonId={id} onSaved={reload} />
            {data.quizzes.map((quiz) => (
              <div key={quiz.id} className="manage-group">
                <div className="manage-group-header">
                  <h3>{quiz.title}</h3>
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={async () => {
                      await deleteQuiz(quiz.id)
                      reload()
                    }}
                  >
                    Delete quiz
                  </button>
                </div>
                <AddQuizQuestionForm quizId={quiz.id} onSaved={reload} />
                <ul className="manage-list">
                  {(data.questionsByQuiz[quiz.id] ?? []).map((question) => (
                    <li key={question.id}>
                      <span>
                        [{question.type}] {question.prompt}
                      </span>
                      <button
                        type="button"
                        className="btn-danger"
                        onClick={async () => {
                          await deleteQuizQuestion(question.id)
                          reload()
                        }}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </>
      ) : null}
    </Layout>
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
