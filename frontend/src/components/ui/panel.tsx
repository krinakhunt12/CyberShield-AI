import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Standard dashboard surface: labelled section with optional eyebrow and header actions. */
export function Panel({ title, eyebrow, actions, children, className, flush = false }: {
  title: string; eyebrow?: string; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean
}) {
  const id = useId()
  return (
    <section className={cn('glass enter flex min-w-0 flex-col', className)} aria-labelledby={id}>
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 id={id} className="text-base font-semibold">{title}</h2>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 text-sm">{actions}</div>}
      </header>
      <div className={cn('flex-1 pt-4', flush ? '' : 'px-5 pb-5')}>{children}</div>
    </section>
  )
}
