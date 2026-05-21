export interface Topic {
  id: number
  title: string
  description: string
  sort_order: number
}

export interface Lesson {
  id: number
  topic_id: number
  title: string
  body_markdown: string
  sort_order: number
}

export interface Flashcard {
  id: number
  lesson_id: number
  front: string
  back: string
}

export interface Quiz {
  id: number
  lesson_id: number
  title: string
}

export type QuizQuestionType = 'multiple_choice' | 'short_answer'

export interface QuizQuestion {
  id: number
  quiz_id: number
  type: QuizQuestionType
  prompt: string
  options_json: string | null
  correct_answer: string
  explanation: string
}

export interface TopicInput {
  title: string
  description?: string
  sort_order?: number
}

export interface LessonInput {
  title: string
  body_markdown?: string
  sort_order?: number
}

export interface FlashcardInput {
  front: string
  back: string
}

export interface QuizInput {
  title: string
}

export interface QuizQuestionInput {
  type: QuizQuestionType
  prompt: string
  options_json?: string | null
  correct_answer: string
  explanation?: string
}

export interface FlashcardAttemptInput {
  flashcard_id: number
  correct: boolean
}

export interface FlashcardSessionStats {
  correct: number
  total: number
  has_session: boolean
}

export interface QuizAnswerItem {
  question_id: number
  answer: string
}

export interface QuizSubmitInput {
  quiz_id: number
  answers: QuizAnswerItem[]
}

export interface QuestionResult {
  question_id: number
  correct: boolean
  user_answer: string
  correct_answer: string
  explanation: string
}

export interface QuizSubmitResponse {
  quiz_id: number
  lesson_id: number
  correct_count: number
  total_count: number
  score_percent: number
  results: QuestionResult[]
}

export type ExplainContextType = 'quiz' | 'flashcard'

export interface ExplainInput {
  context_type: ExplainContextType
  lesson_id: number
  prompt: string
  user_answer?: string
  correct_answer?: string
  question_id?: number
}

export interface ExplainResponse {
  explanation: string
  cached: boolean
}

export interface GeneratedFlashcard {
  front: string
  back: string
}

export interface GeneratedQuizQuestion {
  type: QuizQuestionType
  prompt: string
  options_json: string | null
  correct_answer: string
  explanation?: string
}

export interface GeneratedQuiz {
  title: string
  questions: GeneratedQuizQuestion[]
}

export interface GeneratedLesson {
  title: string
  body_markdown: string
  sort_order: number
  flashcards: GeneratedFlashcard[]
  quizzes: GeneratedQuiz[]
}

export interface GeneratedDraft {
  title: string
  description: string
  sort_order: number
  lessons: GeneratedLesson[]
}

export interface GenerateContentInput {
  topic_focus: string
}

export interface GenerateContentResponse {
  draft: GeneratedDraft
}

export interface GenerateFromMarkdownInput {
  body_markdown?: string
  lesson_id?: number
  title_hint?: string
}

export interface GeneratedStudyItems {
  suggested_title: string
  flashcards: GeneratedFlashcard[]
  quizzes: GeneratedQuiz[]
}

export interface GenerateFromMarkdownResponse {
  draft: GeneratedStudyItems
  source_markdown: string
}

export const MAX_MARKDOWN_LENGTH = 12000

export interface WeakAreaItem {
  kind: string
  topic_id: number
  topic_title: string
  lesson_id: number | null
  lesson_title: string | null
  reasons: string[]
  review_lesson_id: number | null
}
