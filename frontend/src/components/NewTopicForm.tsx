import { useState } from 'react'
import { createTopic } from '../api/client'
import { ContentForm, FormField } from './ContentForm'

interface NewTopicFormProps {
  onCreated: () => void
}

export function NewTopicForm({ onCreated }: NewTopicFormProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  return (
    <ContentForm
      title="Add topic"
      submitLabel="Create topic"
      onSuccess={() => {
        setTitle('')
        setDescription('')
        onCreated()
      }}
      onSubmit={async () => {
        await createTopic({ title: title.trim(), description: description.trim() })
      }}
    >
      <FormField label="Title">
        <input
          required
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </FormField>
      <FormField label="Description">
        <textarea
          rows={3}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </FormField>
    </ContentForm>
  )
}
