import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert as Banner } from '@/components/ui/alert'
import { SeverityBadge, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { Overlay } from '@/components/ui/overlay'
import { ErrorState, Loading } from '@/components/ui/states'
import { toast } from '@/components/ui/toast'
import { api, ApiError } from '@/services/api'
import { useAuth } from '@/stores/auth'
import type { Alert, AlertNote, AlertStatus } from '@/types/api'
import { fmtDate, label } from '@/utils/format'

// Mirrors the server workflow (the server enforces it): New -> Acknowledged -> Investigating -> Resolved / False positive.
const NEXT: Record<AlertStatus, AlertStatus[]> = {
  new: ['acknowledged', 'false_positive'],
  acknowledged: ['investigating', 'resolved', 'false_positive'],
  investigating: ['resolved', 'false_positive'],
  resolved: ['investigating'],
  false_positive: ['investigating'],
}
// Mirrors backend/app/risk_engine/scoring.py.
const RISK_WEIGHT = { critical: 40, high: 25, medium: 10, low: 3 }
const ACTION_LABEL: Record<AlertStatus, string> = { new: 'New', acknowledged: 'Acknowledge', investigating: 'Start investigation', resolved: 'Mark resolved', false_positive: 'False positive' }

export function AlertDrawer({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const qc = useQueryClient()
  const me = useAuth((s) => s.user)
  const [comment, setComment] = useState('')
  const [note, setNote] = useState('')
  const alert = useQuery({ queryKey: ['alert', id], queryFn: () => api<Alert>(`/alerts/${id}`), enabled: !!id })
  const timeline = useQuery({ queryKey: ['alert-timeline', id], queryFn: () => api<AlertNote[]>(`/alerts/${id}/timeline`), enabled: !!id })
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['alert', id] }); void qc.invalidateQueries({ queryKey: ['alert-timeline', id] }); onChanged() }
  const setStatus = useMutation({ mutationFn: (s: AlertStatus) => api(`/alerts/${id}/status`, { method: 'POST', body: { status: s, comment } }), onSuccess: () => { setComment(''); toast('Alert status updated.'); refresh() } })
  const assignMe = useMutation({ mutationFn: () => api(`/alerts/${id}/assign`, { method: 'POST', body: { user_id: me?.id } }), onSuccess: () => { toast('Alert assigned to you.'); refresh() } })
  const addNote = useMutation({ mutationFn: () => api(`/alerts/${id}/notes`, { method: 'POST', body: { body: note } }), onSuccess: () => { setNote(''); toast('Note added.'); refresh() } })
  const err = [setStatus, assignMe, addNote].map((m) => m.error).find(Boolean)
  const a = alert.data

  return (
    <Overlay open={!!id} onClose={onClose} title="Alert investigation" side>
      {alert.isPending ? <Loading what="alert" /> : alert.isError || !a ? <ErrorState what="alert" /> : (
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2"><SeverityBadge severity={a.severity} /><StatusPill status={a.status} />{a.is_synthetic && <SyntheticBadge />}</div>
            <h3 className="mt-3 text-lg font-semibold">{a.title}</h3>
            <p className="mt-1 text-sm text-muted">{a.description}</p>
            <p className="mt-2 text-xs text-muted">{a.rule_id} · source: {a.source} · {fmtDate(a.created_at)}{a.device_id && <> · <Link className="text-violet hover:underline" to={`/devices/${a.device_id}`}>{a.device_hostname}</Link></>}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            {([
              ['Affected endpoint', a.device_hostname ?? '—'], ['Detection source', `${a.source} · ${a.rule_id}`], ['Category', a.category],
              ['Detection score', a.score == null ? 'None (rule-based)' : String(a.score)],
            ] as const).map(([k, v]) => <div key={k} className="rounded-xl border border-border bg-bg-2/70 p-3"><dt className="eyebrow">{k}</dt><dd className="mt-1 break-words">{v}</dd></div>)}
          </dl>
          <p className="text-xs text-faint">While open, this {a.severity} alert adds {RISK_WEIGHT[a.severity]} points to the device risk score (capped at 100). The score is a heuristic, not a probability.</p>

          {err && <Banner>{err instanceof ApiError ? err.message : 'Action failed.'}</Banner>}
          <PermissionGate permission="alerts:manage">
            <div className="space-y-3 rounded-xl border border-border p-4">
              <div className="text-sm font-medium">Investigation</div>
              <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} placeholder="Optional comment for this status change" aria-label="Status comment" className="h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm" />
              <div className="flex flex-wrap gap-2">
                {NEXT[a.status].map((s) => <Button key={s} size="sm" variant={s === 'false_positive' ? 'outline' : 'primary'} disabled={setStatus.isPending} onClick={() => setStatus.mutate(s)}>{setStatus.isPending && setStatus.variables === s ? 'Saving…' : ACTION_LABEL[s]}</Button>)}
                {a.assigned_to !== me?.id && <Button size="sm" variant="outline" disabled={assignMe.isPending} onClick={() => assignMe.mutate()}>Assign to me</Button>}
              </div>
              {a.assigned_to && <p className="text-xs text-muted">{a.assigned_to === me?.id ? 'Assigned to you' : 'Assigned to another administrator'}</p>}
            </div>
          </PermissionGate>

          {a.mitre.length > 0 && <div><div className="mb-2 text-sm font-medium">MITRE ATT&amp;CK</div><div className="flex flex-wrap gap-2">{a.mitre.map((t) => <a key={t} href={`https://attack.mitre.org/techniques/${t.replace('.', '/')}/`} target="_blank" rel="noopener noreferrer" className="rounded-full border border-border bg-card-2 px-3 py-1 text-xs text-violet hover:underline">{t}</a>)}</div></div>}

          <div>
            <div className="mb-2 text-sm font-medium">Recommended investigation steps</div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">{a.recommendations.map((r) => <li key={r}>{r}</li>)}</ol>
          </div>

          <div>
            <div className="mb-2 text-sm font-medium">Evidence</div>
            <dl className="divide-y divide-border rounded-xl border border-border text-sm">
              {Object.entries(a.evidence).map(([k, v]) => (
                <div key={k} className="grid grid-cols-3 gap-2 px-3 py-2"><dt className="text-muted">{label(k)}</dt><dd className="col-span-2 break-all">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd></div>
              ))}
            </dl>
          </div>

          <div>
            <div className="mb-2 text-sm font-medium">Investigation timeline &amp; notes</div>
            {timeline.data?.length === 0 && <p className="text-sm text-muted">No activity yet.</p>}
            <ul className="space-y-3 border-l border-border pl-4">
              {timeline.data?.map((n) => (
                <li key={n.id} className="text-sm"><div className="text-xs text-muted">{fmtDate(n.created_at)} · {n.author_name ?? 'system'} · {n.kind}</div><div>{n.body}</div></li>
              ))}
            </ul>
            <PermissionGate permission="alerts:manage">
              <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate() }}>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Add an investigation note" aria-label="Investigation note" className="h-10 flex-1 rounded-lg border border-border bg-bg px-3 text-sm" />
                <Button type="submit" size="md" disabled={addNote.isPending || !note.trim()}>Add</Button>
              </form>
            </PermissionGate>
          </div>
        </div>
      )}
    </Overlay>
  )
}
