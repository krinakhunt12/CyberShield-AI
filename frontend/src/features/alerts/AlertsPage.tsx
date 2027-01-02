import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, ChevronRight, FolderOpen, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PermissionGate } from '@/components/PermissionGate'
import { SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { api } from '@/services/api'
import type { Alert, AlertStatus, Page } from '@/types/api'
import { fmtDate, label, timeAgo } from '@/utils/format'
import { AlertDrawer } from './AlertDrawer'

const SEVERITIES = ['critical', 'high', 'medium', 'low']
const CATEGORIES = ['usb', 'process', 'network', 'resource']

/** All-time total straight from the list endpoint (page_size=1, only `total` is used). */
const useCount = (query: string) =>
  useQuery({ queryKey: ['alerts', 'count', query], queryFn: () => api<Page<Alert>>(`/alerts?page_size=1&${query}`), refetchInterval: 15_000 }).data?.total

function Count({ title, value, icon: Icon, color }: { title: string; value: number | undefined; icon: typeof ShieldAlert; color: string }) {
  return (
    <div className="glass flex items-center gap-4 p-4">
      <span className="grid size-10 place-items-center rounded-xl" style={{ background: `${color}1f`, color }}><Icon size={18} aria-hidden /></span>
      <div><div className="text-2xl font-semibold leading-none">{value ?? '—'}</div><div className="mt-1 text-xs text-muted">{title}</div></div>
    </div>
  )
}

export function AlertsPage() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  // Filters can be preset by links such as /alerts?severity=critical or /alerts?status=all.
  const [f, setF] = useState(() => {
    const status = params.get('status')
    return { q: '', severity: params.get('severity') ?? '', status: status === 'all' ? '' : (status ?? 'open'), category: '', from: '', to: '', sort: '-created_at' }
  })
  const [page, setPage] = useState(1)
  const openId = params.get('open')
  const qs = new URLSearchParams({ page: String(page), page_size: '15', sort: f.sort })
  for (const [k, v] of Object.entries(f)) if (v && !['sort', 'from', 'to'].includes(k)) qs.set(k, v)
  // Date inputs are local days; send the exact UTC instants that bound them.
  if (f.from) qs.set('created_from', new Date(`${f.from}T00:00:00`).toISOString())
  if (f.to) qs.set('created_to', new Date(`${f.to}T23:59:59.999`).toISOString())

  const list = useQuery({ queryKey: ['alerts', qs.toString()], queryFn: () => api<Page<Alert>>(`/alerts?${qs}`), refetchInterval: 15_000 })
  const set = (patch: Partial<typeof f>) => { setF((p) => ({ ...p, ...patch })); setPage(1) }
  const open = useCount('status=open')
  const critical = useCount('status=open&severity=critical')
  const resolved = useCount('status=resolved')
  const dismissed = useCount('status=false_positive')
  const closed = resolved == null || dismissed == null ? undefined : resolved + dismissed
  const field = 'flex flex-col gap-1 text-xs text-faint'

  return (
    <div className="space-y-4">
      <PageHeader title="Threat Center" subtitle="Investigate and resolve security incidents raised by the rule-based detection engine." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Count title="Open alerts · all time" value={open} icon={FolderOpen} color="#f59e0b" />
        <Count title="Critical open alerts" value={critical} icon={ShieldAlert} color="#ef4444" />
        <Count title="Resolved incl. false positives · all time" value={closed} icon={CheckCircle2} color="#22c55e" />
      </div>
      <div className="glass flex flex-wrap items-end gap-3 p-4" role="search" aria-label="Alert filters">
        <label className={`${field} min-w-52 flex-1`}>Search<input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Title or description" className="control" /></label>
        <label className={field}>Severity<select value={f.severity} onChange={(e) => set({ severity: e.target.value })} className="control capitalize"><option value="">All</option>{SEVERITIES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className={field}>Status<select value={f.status} onChange={(e) => set({ status: e.target.value })} className="control"><option value="">All</option><option value="open">Open (not closed)</option>{(['new', 'acknowledged', 'investigating', 'resolved', 'false_positive'] as AlertStatus[]).map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
        <label className={field}>Category<select value={f.category} onChange={(e) => set({ category: e.target.value })} className="control capitalize"><option value="">All</option>{CATEGORIES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label className={field}>From<input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className="control" /></label>
        <label className={field}>To<input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className="control" /></label>
        <label className={field}>Sort<select value={f.sort} onChange={(e) => set({ sort: e.target.value })} className="control"><option value="-created_at">Newest first</option><option value="created_at">Oldest first</option><option value="-severity">Highest severity</option><option value="severity">Lowest severity</option></select></label>
      </div>
      <section className="glass overflow-hidden" aria-label="Alerts">
        {list.isPending ? <Loading what="alerts" /> : list.isError ? <ErrorState what="alerts" onRetry={() => void list.refetch()} /> : list.data.items.length === 0 ? (
          <EmptyState title="No alerts match these filters" hint="Detections from the agent (USB, process, network, resource rules) are listed here as they happen." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm">
            <thead><tr>{['Alert ID', 'Threat', 'Endpoint', 'Category', 'Severity', 'Status', 'Detected at', 'Actions'].map((h) => <th key={h} className="eyebrow px-4 py-3">{h}</th>)}</tr></thead>
            <tbody>{list.data.items.map((a) => (
              <tr key={a.id} onClick={() => setParams({ open: a.id })} className="cursor-pointer border-t border-border transition-colors hover:bg-violet/5">
                <td className="px-4 py-3 font-mono text-xs text-faint" title={a.id}>{a.id.slice(0, 8)}</td>
                <td className="max-w-80 px-4 py-3"><div className="truncate font-medium" title={a.title}>{a.title}</div><div className="text-xs text-faint">{a.rule_id} · {a.source}</div></td>
                <td className="px-4 py-3 text-muted">{a.device_hostname ?? '—'} {a.is_synthetic && <SyntheticBadge />}</td>
                <td className="px-4 py-3 capitalize text-muted">{a.category}</td>
                <td className="px-4 py-3"><SeverityBadge severity={a.severity} /></td>
                <td className="px-4 py-3"><StatusPill status={a.status} /></td>
                <td className="whitespace-nowrap px-4 py-3 text-muted" title={fmtDate(a.created_at)}>{timeAgo(a.created_at)}</td>
                <td className="px-4 py-3"><button onClick={(e) => { e.stopPropagation(); setParams({ open: a.id }) }} aria-label={`Investigate ${a.title}`} className="inline-flex items-center gap-1 text-electric hover:underline">Investigate<ChevronRight size={14} aria-hidden /></button></td>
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
      <p className="text-xs text-faint">Detections are currently rule-based. Machine-learning detectors are added in a later phase and will be labelled by source.</p>
    </div>
  )
}
