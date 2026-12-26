import { cn } from '@/lib/utils'

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  const styles = {
    error: 'border-critical/40 bg-critical/10 text-critical',
    success: 'border-success/40 bg-success/10 text-success',
    info: 'border-cyan/40 bg-cyan/10 text-cyan',
  }[kind]
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={cn('rounded-lg border px-3 py-2 text-sm', styles)}>
      {children}
    </div>
  )
}
