import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ContentEditorPage } from './pages/ContentEditorPage'
import { FlashcardStudyPage } from './pages/FlashcardStudyPage'
import { GenerateContentPage } from './pages/GenerateContentPage'
import { QuizPage } from './pages/QuizPage'
import { WeakAreasPage } from './pages/WeakAreasPage'
import { LessonPage } from './pages/LessonPage'
import { TopicDetailPage } from './pages/TopicDetailPage'
import { TopicsPage } from './pages/TopicsPage'
import './App.css'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<TopicsPage />} />
        <Route path="/topics/:topicId" element={<TopicDetailPage />} />
        <Route path="/lessons/:lessonId" element={<LessonPage />} />
        <Route path="/lessons/:lessonId/edit" element={<ContentEditorPage />} />
        <Route path="/lessons/:lessonId/flashcards/study" element={<FlashcardStudyPage />} />
        <Route path="/lessons/:lessonId/quizzes/:quizId" element={<QuizPage />} />
        <Route path="/weak-areas" element={<WeakAreasPage />} />
        <Route path="/generate" element={<GenerateContentPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
