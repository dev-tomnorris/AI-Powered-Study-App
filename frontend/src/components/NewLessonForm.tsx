import { useState } from 'react'
import { createLesson } from '../api/client'
import { ContentForm, FormField } from './ContentForm'

interface NewLessonFormProps {
  topicId: number
  onCreated: () => void
}

export function NewLessonForm({ topicId, onCreated }: NewLessonFormProps) {
  const [title, setTitle] = useState('')
  const [bodyMarkdown, setBodyMarkdown] = useState('')

  return (
    <ContentForm
      title="Add lesson"
      submitLabel="Create lesson"
      onSuccess={() => {
        setTitle('')
        setBodyMarkdown('')
        onCreated()
      }}
      onSubmit={async () => {
        await createLesson(topicId, {
          title: title.trim(),
          body_markdown: bodyMarkdown,
        })
      }}
    >
      <FormField label="Title">
        <input
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </FormField>
      <FormField label="Lesson content (markdown)">
        <textarea
          rows={6}
          value={bodyMarkdown}
          onChange={(event) => setBodyMarkdown(event.target.value)}
        />
      </FormField>
    </ContentForm>
  )
}
