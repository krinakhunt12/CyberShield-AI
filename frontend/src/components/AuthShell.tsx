import { Logo } from '@/components/Logo'
import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center"><Logo size={52} /></div>
        <Card className="space-y-5">
          <div>
            <h1 className="text-xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          {children}
        </Card>
      </div>
    </main>
  )
}
