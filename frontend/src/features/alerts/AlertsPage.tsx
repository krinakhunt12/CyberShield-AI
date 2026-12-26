import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert as Banner } from '@/components/ui/alert'
import { SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { api } from '@/services/api'
import type { Alert, AlertStatus, Page } from '@/types/api'
import { label, timeAgo } from '@/utils/format'
import { AlertDrawer } from './AlertDrawer'

const sel = 'h-10 rounded-lg border border-border bg-card px-2 text-sm'

export function AlertsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [f, setF] = useState({ q: '', severity: '', status: 'open', category: '', sort: '-created_at' })
  const [page, setPage] = useState(1)
  const openId = params.get('open')
  const qs = new URLSearchParams({ page: String(page), page_size: '15', sort: f.sort })
  for (const [k, v] of Object.entries(f)) if (v && k !== 'sort') qs.set(k, v)

  const list = useQuery({ queryKey: ['alerts', qs.toString()], queryFn: () => api<Page<Alert>>(`/alerts?${qs}`), refetchInterval: 15_000 })
  const set = (patch: Partial<typeof f>) => { setF((p) => ({ ...p, ...patch })); setPage(1) }

  return (
    <div className="space-y-5">
      <PageHeader title="Threat center" />
      <div className="glass flex flex-wrap items-end gap-3 p-4">
        <label className="flex flex-col gap-1 text-xs text-muted">Search<input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Title or description" className={`${sel} w-56 text-fg`} /></label>
        <label className="flex flex-col gap-1 text-xs text-muted">Severity<select value={f.severity} onChange={(e) => set({ severity: e.target.value })} className={`${sel} text-fg`}><option value="">All</option>{['critical', 'high', 'medium', 'low'].map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs text-muted">Status<select value={f.status} onChange={(e) => set({ status: e.target.value })} className={`${sel} text-fg`}><option value="">All</option><option value="open">Open (not closed)</option>{(['new', 'acknowledged', 'investigating', 'resolved', 'false_positive'] as AlertStatus[]).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs text-muted">Category<select value={f.category} onChange={(e) => set({ category: e.target.value })} className={`${sel} text-fg`}><option value="">All</option>{['usb', 'process', 'network', 'resource'].map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-xs text-muted">Sort<select value={f.sort} onChange={(e) => set({ sort: e.target.value })} className={`${sel} text-fg`}><option value="-created_at">Newest first</option><option value="created_at">Oldest first</option><option value="-severity">Highest severity</option><option value="severity">Lowest severity</option></select></label>
      </div>
      <section className="glass overflow-hidden">
        {list.isPending ? <Loading what="alerts" /> : list.isError ? <ErrorState what="alerts" /> : list.data.items.length === 0 ? (
          <EmptyState title="No alerts match these filters" hint="Detections from the agent (USB, process, network, resource rules) are listed here as they happen." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-black/30 text-muted"><tr>{['Alert', 'Device', 'Category', 'Severity', 'When', 'Status'].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{list.data.items.map((a) => (
              <tr key={a.id} onClick={() => setParams({ open: a.id })} className="cursor-pointer border-t border-border hover:bg-white/[0.03]">
                <td className="max-w-80 truncate px-5 py-3"><button className="text-left hover:underline" onClick={(e) => { e.stopPropagation(); setParams({ open: a.id }) }}>{a.title}</button><div className="text-xs text-muted">{a.rule_id} · {a.source}</div></td>
                <td className="px-5 py-3 text-muted">{a.device_hostname ?? '—'} {a.is_synthetic && <SyntheticBadge />}</td>
                <td className="px-5 py-3 capitalize text-muted">{a.category}</td><td className="px-5 py-3"><SeverityBadge severity={a.severity} /></td>
                <td className="px-5 py-3 text-muted">{timeAgo(a.created_at)}</td><td className="px-5 py-3"><StatusPill status={a.status} /></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
      {list.data && list.data.total > list.data.page_size && (
        <div className="flex items-center gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {Math.ceil(list.data.total / list.data.page_size)} · {list.data.total} alerts</span>
          <Button size="sm" variant="outline" disabled={page * list.data.page_size >= list.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
      <PermissionGate permission="alerts:read"><AlertDrawer id={openId} onClose={() => setParams({})} onChanged={() => void qc.invalidateQueries({ queryKey: ['alerts'] })} /></PermissionGate>
      <Banner kind="info">Detections are currently rule-based. Machine-learning detectors are added in a later phase and will be labelled by source.</Banner>
    </div>
  )
}
