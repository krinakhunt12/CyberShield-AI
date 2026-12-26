import { forwardRef, useId, type InputHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string | undefined
}

/** Labelled input with accessible error wiring (aria-invalid / aria-describedby). */
export const Field = forwardRef<HTMLInputElement, Props>(function Field({ label, error, className, id, ...props }, ref) {
  const auto = useId()
  const inputId = id ?? auto
  const errId = `${inputId}-err`
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        className={cn(
          'h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm placeholder:text-muted/70',
          error && 'border-critical',
          className,
        )}
        {...props}
      />
      {error && (
        <p id={errId} role="alert" className="text-sm text-critical">
          {error}
        </p>
      )}
    </div>
  )
})
