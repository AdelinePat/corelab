import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApiError } from '@/lib/api-client'
import { Button } from './Button'
import { ErrorState } from './ErrorState'
import { FormError } from './FormError'
import { ProgressBar } from './ProgressBar'
import { TextField } from './TextField'

describe('Button', () => {
  it('should be a "button" by default, so it never submits a form by mistake', () => {
    render(<Button>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button')
  })

  it('should keep the type it is given', () => {
    render(<Button type="submit">Send</Button>)
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('type', 'submit')
  })

  it('should call onClick when clicked', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('should not call onClick when disabled', async () => {
    const onClick = vi.fn()
    render(
      <Button onClick={onClick} disabled>
        Save
      </Button>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('ErrorState', () => {
  it('should show the message of the server in an alert', () => {
    render(<ErrorState error={new ApiError(500, 'Internal server error')} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Internal server error')
  })

  it('should show the page own text for a 404 when it has one', () => {
    render(<ErrorState error={new ApiError(404, 'Course not found')} notFoundText="This course does not exist." />)
    expect(screen.getByRole('alert')).toHaveTextContent('This course does not exist.')
  })

  it('should keep the server message for a 404 when the page has no own text', () => {
    render(<ErrorState error={new ApiError(404, 'Course not found')} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Course not found')
  })

  it('should explain a network problem for any other error', () => {
    render(<ErrorState error={new TypeError('Failed to fetch')} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server')
  })
})

describe('FormError', () => {
  it('should show the message alone when there is no detail', () => {
    render(<FormError message="Nobody was added" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Nobody was added')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('should show every detail in a list', () => {
    render(<FormError message="The file is not valid" items={['Line 2: email missing', 'Line 5: bad role']} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Line 2: email missing',
      'Line 5: bad role',
    ])
  })

  it('should show no list for an empty list of details', () => {
    render(<FormError message="Error" items={[]} />)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})

describe('ProgressBar', () => {
  it('should tell screen readers the percentage', () => {
    render(<ProgressBar percent={40} label="Progress in PHP" />)
    expect(screen.getByRole('progressbar', { name: 'Progress in PHP' })).toHaveAttribute('aria-valuenow', '40')
  })

  it('should show 0 when there is no percentage yet (null)', () => {
    render(<ProgressBar percent={null} label="Progress in PHP" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('TextField', () => {
  it('should link the label to the input', () => {
    render(<TextField label="Email" />)
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('should show the error and link it to the input for screen readers', () => {
    render(<TextField label="Email" error="Email is required" />)
    const input = screen.getByLabelText('Email')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Email is required')
  })

  it('should not be marked invalid without an error', () => {
    render(<TextField label="Email" />)
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid')
  })

  it('should show the addon next to the input (e.g. a "Show" button)', () => {
    render(<TextField label="Password" type="password" addon={<button type="button">Show</button>} />)
    expect(screen.getByRole('button', { name: 'Show' })).toBeInTheDocument()
  })
})
