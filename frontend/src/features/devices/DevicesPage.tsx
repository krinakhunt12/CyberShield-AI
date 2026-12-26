import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PermissionGate } from '@/components/PermissionGate'
import { Alert } from '@/components/ui/alert'
import { RiskMeter, StatusPill, SyntheticBadge } from '@/components/ui/badges'
import { Button } from '@/components/ui/button'
import { Overlay } from '@/components/ui/overlay'
import { EmptyState, ErrorState, Loading, PageHeader } from '@/components/ui/states'
import { api, ApiError } from '@/services/api'
import type { Device, Page } from '@/types/api'
import { pct, timeAgo } from '@/utils/format'

function AddDevice({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [labelText, setLabelText] = useState('')
  const create = useMutation({
    mutationFn: () => api<{ token: string; expires_at: string }>('/devices/enrollment-tokens', { method: 'POST', body: { label: labelText, valid_minutes: 60 } }),
  })
  const server = window.location.origin
  const cmd = create.data
    ? `cd desktop-agent\n.\\.venv\\Scripts\\python main.py enroll --server ${server} --token ${create.data.token}\n.\\.venv\\Scripts\\python main.py run`
    : ''
  const close = () => { create.reset(); setLabelText(''); onClose() }
  return (
    <Overlay open={open} onClose={close} title="Add a device">
      {!create.data ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">Generates a one-time enrollment token (valid 60 minutes). Install the agent only on computers you are authorised to monitor, and tell their users.</p>
          <label className="block space-y-1.5 text-sm">Label (optional)
            <input value={labelText} onChange={(e) => setLabelText(e.target.value)} maxLength={80} placeholder="e.g. Finance laptop" className="h-10 w-full rounded-lg border border-border bg-bg px-3" />
          </label>
          {create.error && <Alert>{create.error instanceof ApiError ? create.error.message : 'Could not create a token.'}</Alert>}
          <Button onClick={() => create.mutate()} disabled={create.isPending}>Generate token</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <Alert kind="success">Token created. It is shown only once and works for a single device.</Alert>
          <p className="text-sm text-muted">Run these commands on the Windows computer:</p>
          <pre className="overflow-x-auto rounded-lg border border-border bg-black/60 p-3 text-xs leading-relaxed">{cmd}</pre>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => void navigator.clipboard.writeText(cmd)}>Copy commands</Button>
            <Button onClick={close}>Done</Button>
          </div>
        </div>
      )}
    </Overlay>
  )
}

export function DevicesPage() {
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const devices = useQuery({
    queryKey: ['devices', q, page],
    queryFn: () => api<Page<Device>>(`/devices?page=${page}&page_size=15${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    refetchInterval: 15_000,
  })
  return (
    <div className="space-y-5">
      <PageHeader title="Devices">
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} placeholder="Search hostname" aria-label="Search devices" className="h-10 rounded-full border border-border bg-black/40 px-4 text-sm" />
        <PermissionGate permission="devices:manage"><Button onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> Add device</Button></PermissionGate>
      </PageHeader>
      <section className="glass overflow-hidden">
        {devices.isPending ? <Loading what="devices" /> : devices.isError ? <ErrorState what="devices" /> : devices.data.items.length === 0 ? (
          <EmptyState title="No devices registered" hint="Add a device, enroll the Windows agent with the generated token, and it will appear here within seconds." />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-black/30 text-muted"><tr>{['Device', 'Status', 'CPU', 'RAM', 'Disk', 'Risk', 'Open alerts', 'Last seen'].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>{devices.data.items.map((d) => (
              <tr key={d.id} className="border-t border-border hover:bg-white/[0.02]">
                <td className="px-5 py-3"><Link to={`/devices/${d.id}`} className="font-medium hover:underline">{d.hostname}</Link> {d.is_synthetic && <SyntheticBadge />}<div className="text-xs text-muted">{d.os_info.slice(0, 40)} · agent {d.agent_version}</div></td>
                <td className="px-5 py-3"><StatusPill status={d.status === 'revoked' ? 'revoked' : d.online ? 'online' : 'offline'} /></td>
                <td className="px-5 py-3">{pct(d.cpu_percent)}</td><td className="px-5 py-3">{pct(d.ram_percent)}</td><td className="px-5 py-3">{pct(d.disk_percent)}</td>
                <td className="px-5 py-3"><RiskMeter score={d.risk_score} level={d.risk_level} /></td>
                <td className="px-5 py-3">{d.open_alerts}</td><td className="px-5 py-3 text-muted">{timeAgo(d.last_heartbeat_at)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
      {devices.data && devices.data.total > devices.data.page_size && (
        <div className="flex items-center gap-3 text-sm">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span>Page {page} of {Math.ceil(devices.data.total / devices.data.page_size)}</span>
          <Button size="sm" variant="outline" disabled={page * devices.data.page_size >= devices.data.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
      <AddDevice open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}
