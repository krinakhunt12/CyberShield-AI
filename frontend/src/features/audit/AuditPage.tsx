import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { api } from '@/services/api'
import type { AuditLog, Page } from '@/types/api'
import { fmtDate } from '@/utils/format'

export function AuditPage() {
  const [page, setPage] = useState(1)
  const q = useQuery({ queryKey: ['audit', page], queryFn: () => api<Page<AuditLog>>(`/audit-logs?page=${page}&page_size=20`) })
  return (
    <div className="space-y-5">
      <PageHeader title="Audit logs" />
      <section className="glass overflow-hidden">
        {q.isPending ? <Loading what="audit logs" /> : q.isError ? <ErrorState what="audit logs" /> : q.data.items.length === 0 ? <EmptyState title="No audit entries yet" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-black/30 text-muted"><tr>{['Time', 'Action', 'Entity', 'Details', 'IP'].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{q.data.items.map((l) => (
              <tr key={l.id} className="border-t border-border align-top">
                <td className="whitespace-nowrap px-5 py-3 text-muted">{fmtDate(l.created_at)}</td><td className="px-5 py-3 font-mono text-xs">{l.action}</td>
                <td className="px-5 py-3 text-muted">{l.entity_type}</td><td className="max-w-96 truncate px-5 py-3 text-xs text-muted" title={JSON.stringify(l.details)}>{JSON.stringify(l.details)}</td><td className="px-5 py-3 text-muted">{l.ip}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
      {q.data && q.data.total > q.data.page_size && (
        <div className="flex items-center gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {Math.ceil(q.data.total / q.data.page_size)}</span>
          <Button size="sm" variant="outline" disabled={page * q.data.page_size >= q.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}
