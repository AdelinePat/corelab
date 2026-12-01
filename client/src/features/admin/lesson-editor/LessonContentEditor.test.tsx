import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '@/lib/api-client'
import type { LessonAndContent, LessonBlock } from '@/types/lesson-content'
import { useLessonPreview, useUpdateLessonContent } from '../courses/use-admin-courses'
import { useDiscardDraft, useLessonDraft, useSaveDraft } from './use-lesson-draft'
import type { LessonDraft } from './draft-api'
import { AUTOSAVE_DELAY_MS } from './draft-state'
import { LessonContentEditor } from './LessonContentEditor'

// the server is not called: the hooks are replaced by fakes
vi.mock('../courses/use-admin-courses', () => ({
  useLessonPreview: vi.fn(),
  useUpdateLessonContent: vi.fn(),
}))
vi.mock('./use-lesson-draft', () => ({
  useLessonDraft: vi.fn(),
  useSaveDraft: vi.fn(),
  useDiscardDraft: vi.fn(),
}))

const paragraph = (text: string): LessonBlock => ({ type: 'PARAGRAPH', content: { children: [{ type: 'TEXT', text }] } })
const nestedList: LessonBlock = {
  type: 'LIST',
  content: {
    isOrdered: false,
    items: [{ blocks: [paragraph('a'), { type: 'LIST', content: { isOrdered: false, items: [{ blocks: [paragraph('b')] }] } }] }],
  },
}

const PUBLISHED_AT = '2026-11-29T10:00:00.000Z'
const publish = vi.fn()
const saveDraft = vi.fn()
const discard = vi.fn()

type SetupOptions = { publishError?: unknown; draft?: LessonDraft | null }

function setup(blocks: LessonBlock[], { publishError, draft = null }: SetupOptions = {}) {
  const lesson: LessonAndContent = {
    metadata: { id: 7, courseId: 1, title: 'Variables', position: 1, availableFrom: null },
    content: { schemaVersion: 1, updatedAt: PUBLISHED_AT, blocks },
  }
  vi.mocked(useLessonPreview).mockReturnValue({ isPending: false, isError: false, data: lesson } as never)
  vi.mocked(useLessonDraft).mockReturnValue({ isPending: false, isError: false, data: draft } as never)
  vi.mocked(useUpdateLessonContent).mockReturnValue({
    mutateAsync: publish,
    isPending: false,
    isError: publishError !== undefined,
    error: publishError ?? null,
  } as never)
  vi.mocked(useSaveDraft).mockReturnValue({ mutateAsync: saveDraft, isPending: false } as never)
  vi.mocked(useDiscardDraft).mockReturnValue({ mutateAsync: discard, isPending: false, isError: false } as never)
  const onDone = vi.fn()
  render(<LessonContentEditor lessonId={7} onDone={onDone} />)
  return { onDone }
}

// what was sent to the server with the last click on "Publish"
function published() {
  return publish.mock.calls[publish.mock.calls.length - 1][0]
}

beforeEach(() => {
  vi.clearAllMocks()
  publish.mockResolvedValue({})
  discard.mockResolvedValue(undefined)
  saveDraft.mockResolvedValue({ schemaVersion: 1, baseUpdatedAt: PUBLISHED_AT, updatedAt: PUBLISHED_AT, blocks: [] })
})

describe('LessonContentEditor', () => {
  it('should show every block of the lesson in a field, with its markup', () => {
    setup([{ type: 'PARAGRAPH', content: { children: [{ type: 'BOLD', children: [{ type: 'TEXT', text: 'PHP' }] }] } }])
    expect(screen.getByLabelText('Text')).toHaveValue('**PHP**')
  })

  it('should publish the WHOLE content with the version it started from, then delete the draft', async () => {
    const { onDone } = setup([paragraph('Hello'), paragraph('World')])
    const [first] = screen.getAllByLabelText('Text')
    await userEvent.clear(first)
    await userEvent.type(first, 'Hi')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(published()).toEqual({
      schemaVersion: 1,
      updatedAt: PUBLISHED_AT,
      blocks: [paragraph('Hi'), paragraph('World')],
    })
    expect(discard).toHaveBeenCalledOnce()
  })

  it('should move and delete blocks', async () => {
    setup([paragraph('one'), paragraph('two'), paragraph('three')])
    await userEvent.click(screen.getByRole('button', { name: 'Move block 3 up' }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete block 1' }))
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(publish).toHaveBeenCalled())
    expect(published().blocks).toEqual([paragraph('three'), paragraph('two')])
  })

  it('should add a new block at the end', async () => {
    setup([paragraph('intro')])
    await userEvent.selectOptions(screen.getByLabelText('New block'), 'heading')
    await userEvent.click(screen.getByRole('button', { name: '+ Add a block' }))
    await userEvent.type(screen.getByLabelText('Title'), 'Part 1')
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(publish).toHaveBeenCalled())
    expect(published().blocks).toEqual([
      paragraph('intro'),
      { type: 'HEADING', content: { level: 2, children: [{ type: 'TEXT', text: 'Part 1' }] } },
    ])
  })

  it('should send back a block it cannot edit exactly as it was', async () => {
    setup([nestedList, paragraph('end')])
    expect(screen.getByText(/cannot be changed here/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(publish).toHaveBeenCalled())
    expect(published().blocks).toEqual([nestedList, paragraph('end')])
  })

  it('should not let the admin publish a lesson with nothing in it', async () => {
    setup([paragraph('only one')])
    await userEvent.click(screen.getByRole('button', { name: 'Delete block 1' }))

    expect(screen.getByText('A lesson needs at least one block with something in it.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
  })

  it('should leave the editor on Close without publishing', async () => {
    const { onDone } = setup([paragraph('Hello')])
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(onDone).toHaveBeenCalledOnce()
    expect(publish).not.toHaveBeenCalled()
    expect(discard).not.toHaveBeenCalled()
  })

  it('should explain what to do when someone else published the lesson in between (409)', () => {
    setup([paragraph('Hello')], { publishError: new ApiError(409, 'Conflict') })
    expect(screen.getByRole('alert')).toHaveTextContent('Someone published this lesson while you were editing it')
  })

  it('should show the message of the server for another refusal', () => {
    setup([paragraph('Hello')], { publishError: new ApiError(422, 'Unsafe link: javascript: is not allowed') })
    expect(screen.getByRole('alert')).toHaveTextContent('Unsafe link: javascript: is not allowed')
  })

  it('should stay in the editor and keep the draft when publishing fails', async () => {
    publish.mockRejectedValue(new ApiError(409, 'Conflict'))
    const { onDone } = setup([paragraph('Hello')])
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(publish).toHaveBeenCalled())
    expect(onDone).not.toHaveBeenCalled()
    expect(discard).not.toHaveBeenCalled()
  })
})

describe('LessonContentEditor with a draft', () => {
  const draft: LessonDraft = {
    schemaVersion: 1,
    baseUpdatedAt: PUBLISHED_AT,
    updatedAt: '2026-11-30T08:00:00.000Z',
    blocks: [paragraph('my draft')],
  }

  it('should start from the draft and say so', () => {
    setup([paragraph('published')], { draft })

    expect(screen.getByLabelText('Text')).toHaveValue('my draft')
    expect(screen.getByText('Your draft was restored.')).toBeInTheDocument()
  })

  it('should publish the draft with the version it started from', async () => {
    setup([paragraph('published')], { draft })
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => expect(publish).toHaveBeenCalled())
    expect(published()).toEqual({ schemaVersion: 1, updatedAt: PUBLISHED_AT, blocks: [paragraph('my draft')] })
  })

  it('should discard the draft and leave the editor', async () => {
    const { onDone } = setup([paragraph('published')], { draft })
    await userEvent.click(screen.getByRole('button', { name: 'Discard draft' }))

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(discard).toHaveBeenCalledOnce()
    expect(publish).not.toHaveBeenCalled()
  })

  it('should warn when the lesson was published again after the draft was started', () => {
    setup([paragraph('published')], { draft: { ...draft, baseUpdatedAt: '2026-11-28T09:00:00.000Z' } })

    expect(screen.getByRole('status')).toHaveTextContent('published again after your draft was started')
  })

  it('should not offer to discard when there is no draft yet', () => {
    setup([paragraph('published')])
    expect(screen.queryByRole('button', { name: 'Discard draft' })).not.toBeInTheDocument()
  })
})

describe('LessonContentEditor autosave', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should save a draft once, 2 seconds after the admin stops typing', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    setup([paragraph('Hello')])
    await user.type(screen.getByLabelText('Text'), ' world')

    expect(screen.getByText('Unsaved changes…')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS))

    expect(saveDraft).toHaveBeenCalledOnce()
    expect(saveDraft).toHaveBeenCalledWith({
      schemaVersion: 1,
      baseUpdatedAt: PUBLISHED_AT,
      blocks: [paragraph('Hello world')],
    })
    expect(await screen.findByText(/^Draft saved at /)).toBeInTheDocument()
  })

  it('should not save anything while nothing changed', async () => {
    setup([paragraph('Hello')])
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 2))

    expect(saveDraft).not.toHaveBeenCalled()
  })

  it('should send the waiting changes at once on Close', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onDone } = setup([paragraph('Hello')])
    await user.type(screen.getByLabelText('Text'), '!')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(saveDraft).toHaveBeenCalledWith({ schemaVersion: 1, baseUpdatedAt: PUBLISHED_AT, blocks: [paragraph('Hello!')] })
    expect(onDone).toHaveBeenCalledOnce()
  })
})
