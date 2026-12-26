import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert } from '@/components/ui/alert'
import { StatusPill } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { api, ApiError } from '@/services/api'
import type { Page, UsbDevice } from '@/types/api'
import { fmtDate } from '@/utils/format'

const FILTERS = ['', 'unapproved', 'approved', 'blocked'] as const

export function UsbPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<(typeof FILTERS)[number]>('')
  const list = useQuery({ queryKey: ['usb', status], queryFn: () => api<Page<UsbDevice>>(`/usb/devices?page_size=50${status ? `&status=${status}` : ''}`), refetchInterval: 15_000 })
  const decide = useMutation({
    mutationFn: ({ id, s }: { id: string; s: UsbDevice['status'] }) => api(`/usb/devices/${id}/decision`, { method: 'POST', body: { status: s } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usb'] }),
  })
  return (
    <div className="space-y-5">
      <PageHeader title="USB device approvals">
        <label className="flex items-center gap-2 text-sm">Status
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-9 rounded-lg border border-border bg-card px-2">
            {FILTERS.map((f) => <option key={f} value={f}>{f || 'all'}</option>)}
          </select>
        </label>
      </PageHeader>
      <Alert kind="info">Decisions here set the <strong>monitoring policy</strong> that raises alerts. They do not block devices at the operating-system level; enforcement needs Windows device-control policies applied by an administrator.</Alert>
      {decide.error && <Alert>{decide.error instanceof ApiError ? decide.error.message : 'Action failed.'}</Alert>}
      <section className="glass overflow-hidden">
        {list.isPending ? <Loading what="USB devices" /> : list.isError ? <ErrorState what="USB devices" /> : list.data.items.length === 0 ? (
          <EmptyState title="No USB storage devices seen" hint="When an agent sees a removable USB drive it is listed here for approval." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-black/30 text-muted"><tr>{['Device', 'Vendor:Product', 'Serial', 'First seen', 'Policy', 'Action'].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{list.data.items.map((u) => (
              <tr key={u.id} className="border-t border-border">
                <td className="px-5 py-3">{u.name || 'USB storage'}</td><td className="px-5 py-3 text-muted">{u.vendor_id}:{u.product_id}</td><td className="px-5 py-3 text-muted">{u.serial || '—'}</td>
                <td className="px-5 py-3 text-muted">{fmtDate(u.first_seen_at)}</td><td className="px-5 py-3"><StatusPill status={u.status} /></td>
                <td className="px-5 py-3"><PermissionGate permission="usb:approve"><div className="flex gap-2">
                  {u.status !== 'approved' && <Button size="sm" onClick={() => decide.mutate({ id: u.id, s: 'approved' })}>Approve</Button>}
                  {u.status !== 'blocked' && <Button size="sm" variant="danger" onClick={() => decide.mutate({ id: u.id, s: 'blocked' })}>Block</Button>}
                  {u.status !== 'unapproved' && <Button size="sm" variant="outline" onClick={() => decide.mutate({ id: u.id, s: 'unapproved' })}>Reset</Button>}
                </div></PermissionGate></td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </div>
  )
}
