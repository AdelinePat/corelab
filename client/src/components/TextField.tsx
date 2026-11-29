import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  error?: string
  addon?: ReactNode // e.g. a "Show" button next to a password
}

// forwardRef: react-hook-form needs to reach the real <input>
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, error, addon, className = '', ...props },
  ref,
) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`h-11 w-full rounded-md border bg-white px-3 text-sm focus:outline-2 focus:outline-primary ${error ? 'border-red-600' : 'border-slate-400'}`}
          {...props}
        />
        {addon}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
})
