import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '@/lib/api-client'
import type { LessonAndContent, LessonBlock } from '@/types/lesson-content'
import { useLessonPreview, useUpdateLessonContent } from '../courses/use-admin-courses'
import { LessonContentEditor } from './LessonContentEditor'

// the server is not called: the two hooks are replaced by fakes
vi.mock('../courses/use-admin-courses', () => ({
  useLessonPreview: vi.fn(),
  useUpdateLessonContent: vi.fn(),
}))

const paragraph = (text: string): LessonBlock => ({ type: 'PARAGRAPH', content: { children: [{ type: 'TEXT', text }] } })
const nestedList: LessonBlock = {
  type: 'LIST',
  content: {
    isOrdered: false,
    items: [{ blocks: [paragraph('a'), { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [paragraph('b')] }] } }] }],
  },
}

const mutate = vi.fn()

function setup(blocks: LessonBlock[], saveState: { error?: unknown } = {}) {
  const lesson: LessonAndContent = {
    metadata: { id: 7, courseId: 1, title: 'Variables', position: 1, availableFrom: null },
    content: { schemaVersion: 1, updatedAt: '2026-11-29T10:00:00.000Z', blocks },
  }
  vi.mocked(useLessonPreview).mockReturnValue({ isPending: false, isError: false, data: lesson } as never)
  vi.mocked(useUpdateLessonContent).mockReturnValue({
    mutate,
    isPending: false,
    isError: saveState.error !== undefined,
    error: saveState.error ?? null,
  } as never)
  const onDone = vi.fn()
  render(<LessonContentEditor lessonId={7} onDone={onDone} />)
  return { onDone }
}

// what was sent to the server with the last click on "Save"
function sent() {
  return mutate.mock.calls[mutate.mock.calls.length - 1][0]
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('LessonContentEditor', () => {
  it('should show every block of the lesson in a field, with its markup', () => {
    setup([{ type: 'PARAGRAPH', content: { children: [{ type: 'BOLD', children: [{ type: 'TEXT', text: 'PHP' }] }] } }])
    expect(screen.getByLabelText('Text')).toHaveValue('**PHP**')
  })

  it('should send the WHOLE content with the version it started from', async () => {
    setup([paragraph('Hello'), paragraph('World')])
    const [first] = screen.getAllByLabelText('Text')
    await userEvent.clear(first)
    await userEvent.type(first, 'Hi')
    await userEvent.click(screen.getByRole('button', { name: 'Save the content' }))

    expect(sent()).toEqual({
      schemaVersion: 1,
      updatedAt: '2026-11-29T10:00:00.000Z',
      blocks: [paragraph('Hi'), paragraph('World')],
    })
  })

  it('should move and delete blocks', async () => {
    setup([paragraph('one'), paragraph('two'), paragraph('three')])
    await userEvent.click(screen.getByRole('button', { name: 'Move block 3 up' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete block 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save the content' }))

    expect(sent().blocks).toEqual([paragraph('three'), paragraph('two')])
  })

  it('should add a new block at the end', async () => {
    setup([paragraph('intro')])
    await userEvent.selectOptions(screen.getByLabelText('New block'), 'heading')
    await userEvent.click(screen.getByRole('button', { name: '+ Add a block' }))
    await userEvent.type(screen.getByLabelText('Title'), 'Part 1')
    await userEvent.click(screen.getByRole('button', { name: 'Save the content' }))

    expect(sent().blocks).toEqual([
      paragraph('intro'),
      { type: 'HEADING', content: { level: 2, children: [{ type: 'TEXT', text: 'Part 1' }] } },
    ])
  })

  it('should send back a block it cannot edit exactly as it was', async () => {
    setup([nestedList, paragraph('end')])
    expect(screen.getByText(/cannot be changed here/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save the content' }))

    expect(sent().blocks).toEqual([nestedList, paragraph('end')])
  })

  it('should not let the admin save a lesson with nothing in it', async () => {
    setup([paragraph('only one')])
    await userEvent.click(screen.getByRole('button', { name: 'Delete block 1' }))

    expect(screen.getByText('A lesson needs at least one block with something in it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save the content' })).toBeDisabled()
  })

  it('should leave the editor without saving on Cancel', async () => {
    const { onDone } = setup([paragraph('Hello')])
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(onDone).toHaveBeenCalledOnce()
    expect(mutate).not.toHaveBeenCalled()
  })

  it('should explain what to do when someone else saved the lesson in between (409)', () => {
    setup([paragraph('Hello')], { error: new ApiError(409, 'Conflict') })
    expect(screen.getByRole('alert')).toHaveTextContent('Someone saved this lesson while you were editing it')
  })

  it('should show the message of the server for another refusal', () => {
    setup([paragraph('Hello')], { error: new ApiError(422, 'Unsafe link: javascript: is not allowed') })
    expect(screen.getByRole('alert')).toHaveTextContent('Unsafe link: javascript: is not allowed')
  })
})
