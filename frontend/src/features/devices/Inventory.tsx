import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { Row, Table } from '@/components/ui/table'
import { api } from '@/services/api'
import type { Inventory, InventoryReport } from '@/types/api'
import { bytes, fmtDate, timeAgo } from '@/utils/format'

export const INVENTORY_TABS = ['Hardware & OS', 'Security Posture', 'Storage & Adapters', 'Software'] as const
export type InventoryTab = (typeof INVENTORY_TABS)[number]

const CHECK = {
  pass: { icon: CheckCircle2, text: 'Pass', color: 'text-success' },
  fail: { icon: XCircle, text: 'Needs attention', color: 'text-critical' },
  unknown: { icon: HelpCircle, text: 'Could not read', color: 'text-faint' },
}
const yesNo = (v: boolean | null | undefined) => (v == null ? '—' : v ? 'Yes' : 'No')

function Facts({ rows }: { rows: [string, string | number | null | undefined][] }) {
  return <dl className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">{rows.map(([k, v]) => <div key={k}><dt className="eyebrow">{k}</dt><dd className="mt-1 break-words text-sm">{v || v === 0 ? v : '—'}</dd></div>)}</dl>
}

function Software({ items }: { items: NonNullable<Inventory['software']> }) {
  const [text, setText] = useState('')
  const needle = text.trim().toLowerCase()
  const rows = items.filter((s) => !needle || `${s.name} ${s.publisher}`.toLowerCase().includes(needle))
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search software or publisher" aria-label="Search software" className="control w-64" />
        <span className="text-sm text-muted">{rows.length} of {items.length} installed programs</span>
      </div>
      {rows.length === 0 ? <EmptyState title="No software matches" /> : (
        <Table cols={['Name', 'Version', 'Publisher']}>
          {rows.map((s) => <Row key={`${s.name}-${s.version}`}><td className="px-4 py-2">{s.name}</td><td className="px-4 py-2 text-muted">{s.version || '—'}</td><td className="px-4 py-2 text-muted">{s.publisher || '—'}</td></Row>)}
        </Table>
      )}
    </>
  )
}

export function InventoryPanel({ deviceId, tab }: { deviceId: string; tab: InventoryTab }) {
  const q = useQuery({ queryKey: ['device', deviceId, 'inventory'], queryFn: () => api<InventoryReport>(`/devices/${deviceId}/inventory`), refetchInterval: 60_000 })
  if (q.isPending) return <Loading what="inventory" />
  if (q.isError) return <ErrorState what="inventory" onRetry={() => void q.refetch()} />
  const inv = q.data.inventory
  if (!inv) return <EmptyState title="No inventory received yet" hint="Agent 0.2.0 or newer sends it on start and then hourly. Restart the agent on this computer to send it now." />
  const os = inv.os, hw = inv.hardware

  return (
    <>
      {tab === 'Hardware & OS' && <Facts rows={[
        ['Operating system', os?.name], ['Version', os?.version], ['Build', os?.build], ['Architecture', os?.architecture], ['Booted', os?.boot_time ? `${fmtDate(os.boot_time)} (${timeAgo(os.boot_time)})` : null],
        ['Manufacturer', hw?.manufacturer], ['Model', hw?.model], ['BIOS', hw?.bios_version], ['Processor', hw?.cpu_model],
        ['Cores / threads', hw?.cpu_cores ? `${hw.cpu_cores} / ${hw.cpu_threads ?? '—'}` : null], ['Max clock', hw?.cpu_mhz ? `${(hw.cpu_mhz / 1000).toFixed(2)} GHz` : null],
        ['Memory', bytes(hw?.ram_total_bytes)], ['Page file', bytes(hw?.swap_total_bytes)],
        ['Battery', hw?.battery_percent == null ? 'No battery reported' : `${hw.battery_percent}% · ${hw.on_ac_power ? 'charging / on power' : 'on battery'}`],
        ['Signed-in users', inv.users?.map((u) => u.name).join(', ')],
      ]} />}
      {tab === 'Security Posture' && (
        <>
          <ul className="grid gap-3 p-5 md:grid-cols-2">
            {q.data.checks.map((c) => {
              const s = CHECK[c.status]
              return <li key={c.key} className="flex items-center gap-3 rounded-xl border border-border bg-bg-2/70 p-3"><s.icon size={20} className={s.color} aria-hidden /><span className="flex-1 text-sm">{c.label}</span><span className={`text-xs ${s.color}`}>{s.text}</span></li>
            })}
          </ul>
          <p className="px-5 pb-5 text-xs text-faint">{q.data.checks.filter((c) => c.status === 'pass').length} of {q.data.checks.length} configuration checks pass. Read from Windows settings; they do not affect the alert-based risk score. A third-party antivirus is not detected here.</p>
        </>
      )}
      {tab === 'Storage & Adapters' && (
        <>
          <Table cols={['Drive', 'File system', 'Used', 'Total', 'Full', 'Removable']}>
            {(inv.disks ?? []).map((d) => <Row key={d.mount}><td className="px-4 py-2 font-mono">{d.mount}</td><td className="px-4 py-2 text-muted">{d.filesystem || '—'}</td><td className="px-4 py-2">{bytes(d.used_bytes)}</td><td className="px-4 py-2">{bytes(d.total_bytes)}</td><td className="px-4 py-2">{d.total_bytes ? `${Math.round((d.used_bytes / d.total_bytes) * 100)}%` : '—'}</td><td className="px-4 py-2 text-muted">{yesNo(d.removable)}</td></Row>)}
          </Table>
          <div className="border-t border-border">
            <Table cols={['Adapter', 'State', 'Speed', 'MAC', 'Addresses']}>
              {(inv.adapters ?? []).map((a) => <Row key={a.name}><td className="px-4 py-2">{a.name}</td><td className="px-4 py-2 text-muted">{a.up ? 'Up' : 'Down'}</td><td className="px-4 py-2 text-muted">{a.speed_mbps ? `${a.speed_mbps} Mbps` : '—'}</td><td className="px-4 py-2 font-mono text-xs">{a.mac || '—'}</td><td className="break-all px-4 py-2 font-mono text-xs text-muted">{a.addresses.join(', ') || '—'}</td></Row>)}
            </Table>
          </div>
        </>
      )}
      {tab === 'Software' && <Software items={inv.software ?? []} />}
      <p className="border-t border-border px-5 py-3 text-xs text-faint">Inventory received {timeAgo(q.data.collected_at)}.</p>
    </>
  )
}
