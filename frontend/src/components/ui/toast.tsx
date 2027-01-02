import { CheckCircle2, X, XCircle } from 'lucide-react'
import { create } from 'zustand'

type Kind = 'success' | 'error'
interface Item { id: number; kind: Kind; text: string }
const useToasts = create<{ items: Item[]; dismiss: (id: number) => void }>((set) => ({
  items: [],
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}))

let next = 0
export function toast(text: string, kind: Kind = 'success') {
  const id = ++next
  useToasts.setState((s) => ({ items: [...s.items, { id, kind, text }] }))
  setTimeout(() => useToasts.getState().dismiss(id), 4500)
}

export function Toaster() {
  const { items, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="glass enter pointer-events-auto flex items-start gap-3 p-3 text-sm" role="status">
          {t.kind === 'success' ? <CheckCircle2 size={18} className="shrink-0 text-success" aria-hidden /> : <XCircle size={18} className="shrink-0 text-critical" aria-hidden />}
          <span className="flex-1">{t.text}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-faint hover:text-fg"><X size={14} /></button>
        </div>
      ))}
    </div>
  )
}
