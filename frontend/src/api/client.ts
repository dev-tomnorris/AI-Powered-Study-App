import type {
  Flashcard,
  FlashcardInput,
  Lesson,
  LessonInput,
  Quiz,
  QuizInput,
  QuizQuestion,
  FlashcardAttemptInput,
  FlashcardSessionStats,
  QuizQuestionInput,
  QuizSubmitInput,
  QuizSubmitResponse,
  Topic,
  TopicInput,
  ExplainInput,
  ExplainResponse,
  GenerateContentInput,
  GenerateContentResponse,
  GenerateFromMarkdownInput,
  GenerateFromMarkdownResponse,
  WeakAreaItem,
} from './types'

const API_BASE = '/api'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function parseError(response: Response): Promise<string> {
  let message = `Request failed (${response.status})`
  try {
    const body = (await response.json()) as {
      detail?: string | { msg?: string; type?: string }[]
    }
    if (typeof body.detail === 'string') {
      message = body.detail
    } else if (Array.isArray(body.detail) && body.detail.length > 0) {
      message = body.detail.map((item) => item.msg ?? JSON.stringify(item)).join('; ')
    }
  } catch {
    // ignore JSON parse errors
  }
  return message
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init)
  if (!response.ok) {
    throw new ApiError(response.status, await parseError(response))
  }
  if (response.status === 204) {
    return undefined as T
  }
  return response.json() as Promise<T>
}

function jsonBody(body: unknown): RequestInit {
  return {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export function getTopics(): Promise<Topic[]> {
  return request<Topic[]>('/topics')
}

export function getTopic(topicId: number): Promise<Topic> {
  return request<Topic>(`/topics/${topicId}`)
}

export function getLessonsByTopic(topicId: number): Promise<Lesson[]> {
  return request<Lesson[]>(`/lessons?topic_id=${topicId}`)
}

export function getLesson(lessonId: number): Promise<Lesson> {
  return request<Lesson>(`/lessons/${lessonId}`)
}

export function getLessonFlashcards(lessonId: number): Promise<Flashcard[]> {
  return request<Flashcard[]>(`/lessons/${lessonId}/flashcards`)
}

export function getLessonQuizzes(lessonId: number): Promise<Quiz[]> {
  return request<Quiz[]>(`/lessons/${lessonId}/quizzes`)
}

export function getQuizQuestions(quizId: number): Promise<QuizQuestion[]> {
  return request<QuizQuestion[]>(`/quizzes/${quizId}/questions`)
}

export function createTopic(payload: TopicInput): Promise<Topic> {
  return request<Topic>('/topics', { method: 'POST', ...jsonBody(payload) })
}

export function deleteTopic(topicId: number): Promise<void> {
  return request<void>(`/topics/${topicId}`, { method: 'DELETE' })
}

export function createLesson(topicId: number, payload: LessonInput): Promise<Lesson> {
  return request<Lesson>(`/topics/${topicId}/lessons`, {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function createFlashcard(
  lessonId: number,
  payload: FlashcardInput,
): Promise<Flashcard> {
  return request<Flashcard>(`/lessons/${lessonId}/flashcards`, {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function deleteFlashcard(flashcardId: number): Promise<void> {
  return request<void>(`/flashcards/${flashcardId}`, { method: 'DELETE' })
}

export function createQuiz(lessonId: number, payload: QuizInput): Promise<Quiz> {
  return request<Quiz>(`/lessons/${lessonId}/quizzes`, {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function deleteQuiz(quizId: number): Promise<void> {
  return request<void>(`/quizzes/${quizId}`, { method: 'DELETE' })
}

export function createQuizQuestion(
  quizId: number,
  payload: QuizQuestionInput,
): Promise<QuizQuestion> {
  return request<QuizQuestion>(`/quizzes/${quizId}/questions`, {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function deleteQuizQuestion(questionId: number): Promise<void> {
  return request<void>(`/quiz-questions/${questionId}`, { method: 'DELETE' })
}

export function getFlashcardSessionStats(lessonId: number): Promise<FlashcardSessionStats> {
  return request<FlashcardSessionStats>(`/lessons/${lessonId}/flashcard-session-stats`)
}

export function submitFlashcardAttempt(
  payload: FlashcardAttemptInput,
): Promise<void> {
  return request<void>('/study/flashcard-attempt', {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function submitQuiz(payload: QuizSubmitInput): Promise<QuizSubmitResponse> {
  return request<QuizSubmitResponse>('/study/quiz-submit', {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function generateContent(
  payload: GenerateContentInput,
): Promise<GenerateContentResponse> {
  return request<GenerateContentResponse>('/ai/generate-content', {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function generateFromMarkdown(
  payload: GenerateFromMarkdownInput,
): Promise<GenerateFromMarkdownResponse> {
  return request<GenerateFromMarkdownResponse>('/ai/generate-from-markdown', {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function requestExplanation(payload: ExplainInput): Promise<ExplainResponse> {
  return request<ExplainResponse>('/ai/explain', {
    method: 'POST',
    ...jsonBody(payload),
  })
}

export function getWeakAreas(): Promise<WeakAreaItem[]> {
  return request<WeakAreaItem[]>('/weak-areas')
}

export function optionsFromLines(text: string): string {
  const options = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return JSON.stringify(options)
}
