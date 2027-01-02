import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { Overlay } from '@/components/ui/overlay'
import { EmptyState, ErrorState, Loading } from '@/components/ui/states'
import { useDomains } from '@/features/dashboard/data'
import type { DomainRow } from '@/types/api'
import { fmtDate, timeAgo } from '@/utils/format'

const FLAG_LABEL: Record<string, string> = { plaintext_port: 'Plaintext port', uncommon_port: 'Uncommon port' }
const short = (s: string, n = 26) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

function Flags({ row }: { row: DomainRow }) {
  return (
    <div className="flex flex-wrap gap-1">
      {row.flags.map((f) => <span key={f} className="rounded-full border border-amber/40 bg-amber/10 px-2 py-0.5 text-[11px] text-amber">{FLAG_LABEL[f] ?? f}</span>)}
      {row.kind === 'ip' && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-muted">No domain name</span>}
      {row.kind === 'domain' && !row.verified && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-muted" title="The reverse DNS name does not resolve back to the same IP">Unverified name</span>}
    </div>
  )
}

/** Which process talks to which domain. Amber paths are flagged by a rule. Line width follows how often the pair was seen. */
function FlowMap({ rows, onPick }: { rows: DomainRow[]; onPick: (domain: string) => void }) {
  const domains = rows.slice(0, 8)
  const totals = new Map<string, number>()
  for (const d of domains) for (const p of d.processes) totals.set(p.name, (totals.get(p.name) ?? 0) + p.sightings)
  const procs = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n]) => n)
  const h = Math.max(procs.length, domains.length) * 40 + 10
  const y = (i: number, n: number) => (h / n) * (i + 0.5)
  const max = Math.max(1, ...domains.flatMap((d) => d.processes.map((p) => p.sightings)))
  return (
    <svg viewBox={`0 0 800 ${h}`} className="w-full min-w-[560px]" role="group" aria-label="Map of processes connecting to domains">
      {domains.flatMap((d, j) => d.processes.map((p) => {
        const i = procs.indexOf(p.name)
        if (i < 0) return null
        const a = y(i, procs.length), b = y(j, domains.length)
        return <path key={`${p.name}-${d.domain}`} d={`M190 ${a} C 380 ${a}, 400 ${b}, 560 ${b}`} fill="none" stroke={d.flags.length ? '#f59e0b' : '#8b5cf6'} strokeOpacity=".45" strokeWidth={1.5 + (p.sightings / max) * 9}><title>{`${p.name} → ${d.domain}: seen ${p.sightings}×`}</title></path>
      }))}
      {procs.map((n, i) => (
        <g key={n} transform={`translate(0 ${y(i, procs.length)})`}>
          <rect x="1" y="-14" width="189" height="28" rx="14" fill="#161625" stroke="#25253a" />
          <text x="95" y="4" textAnchor="middle" fontSize="12" fill="#f8fafc">{short(n, 24)}<title>{n}</title></text>
        </g>
      ))}
      {domains.map((d, j) => (
        <g key={d.domain} transform={`translate(560 ${y(j, domains.length)})`} className="cursor-pointer" onClick={() => onPick(d.domain)} role="button" tabIndex={0} aria-label={`Inspect ${d.domain} in map`} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(d.domain) } }}>
          <rect x="0" y="-14" width="239" height="28" rx="14" fill="#161625" stroke={d.flags.length ? '#f59e0b' : '#8b5cf6'} />
          <text x="120" y="4" textAnchor="middle" fontSize="12" fill="#f8fafc">{short(d.domain, 32)}<title>{d.domain}</title></text>
        </g>
      ))}
    </svg>
  )
}

export function DomainDetail({ row }: { row: DomainRow }) {
  const facts: [string, string][] = [
    ['First seen', fmtDate(row.first_seen)], ['Last seen', fmtDate(row.last_seen)], ['Times seen', String(row.sightings)],
    ['Ports', row.ports.join(', ') || '—'],
    ['Name check', row.kind === 'ip' ? 'No reverse DNS name' : row.verified ? 'Forward-confirmed' : 'Not confirmed; treat the name with caution'],
  ]
  return (
    <div className="space-y-5 text-sm">
      <Flags row={row} />
      <dl className="space-y-2">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
      {row.hosts.length > 0 && <div><h3 className="mb-1 font-medium">Host names</h3><ul className="space-y-1 break-all font-mono text-xs text-muted">{row.hosts.map((h) => <li key={h}>{h}</li>)}</ul></div>}
      <div><h3 className="mb-1 font-medium">IP addresses</h3><ul className="space-y-1 break-all font-mono text-xs text-muted">{row.ips.map((ip) => <li key={ip}>{ip}</li>)}</ul></div>
      <div><h3 className="mb-1 font-medium">Processes</h3><ul className="space-y-1">{row.processes.map((p) => <li key={p.name} className="flex justify-between"><span>{p.name}</span><span className="text-muted">{p.sightings}×</span></li>)}</ul></div>
      <div><h3 className="mb-1 font-medium">Devices</h3><ul className="space-y-1">{row.devices.map((d) => <li key={d.id}><Link to={`/devices/${d.id}`} className="text-violet hover:underline">{d.hostname}</Link></li>)}</ul></div>
    </div>
  )
}

export function DomainIntelligence() {
  const [hours, setHours] = useState(24)
  const [text, setText] = useState('')
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const close = useCallback(() => setOpen(null), [])
  const q = useDomains(hours)

  const needle = text.trim().toLowerCase()
  const rows = (q.data?.domains ?? []).filter((d) =>
    (!flaggedOnly || d.flags.length > 0) &&
    (!needle || [d.domain, ...d.hosts, ...d.ips, ...d.processes.map((p) => p.name)].some((v) => v.toLowerCase().includes(needle))))
  const shown = all ? rows : rows.slice(0, 12)
  const selected = q.data?.domains.find((d) => d.domain === open)

  return (
    <section className="glass enter min-w-0 p-5" aria-labelledby="domains-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="eyebrow">Network flow</p><h2 id="domains-h" className="text-base font-semibold">Domain intelligence</h2></div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search domain, IP or process" aria-label="Search domains" className="h-9 w-60 rounded-lg border border-border bg-card px-3" />
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Time window" className="h-9 rounded-lg border border-border bg-card px-2">
            <option value={1}>Last hour</option><option value={24}>Last 24 h</option><option value={168}>Last 7 days</option>
          </select>
          <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />Flagged only</label>
        </div>
      </div>

      {q.isPending ? <Loading what="domains" /> : q.isError ? <ErrorState what="domains" /> : q.data.domains.length === 0 ? (
        <EmptyState title="No internet connections seen" hint="Domains appear once an agent reports connections to public addresses." />
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-5">
            {([['Domains', q.data.totals.domains], ['Public IPs', q.data.totals.public_ips], ['Without a name', q.data.totals.unnamed_ips], ['Local addresses', q.data.totals.local_addresses], ['Flagged', q.data.totals.flagged]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/5 py-3"><dt className="text-xs text-muted">{k}</dt><dd className="text-2xl font-semibold">{v}</dd></div>
            ))}
          </dl>
          {rows.length === 0 ? <EmptyState title="Nothing matches your filter" /> : (
            <>
              <div className="mt-5 overflow-x-auto"><FlowMap rows={rows} onPick={setOpen} /></div>
              <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-black/30 text-muted"><tr>{['Domain', 'Processes', 'Devices', 'Ports', 'Seen', 'Last seen', 'Notes'].map((h) => <th key={h} className="px-4 py-3 font-normal">{h}</th>)}</tr></thead>
                <tbody>{shown.map((d) => (
                  <tr key={d.domain} className="border-t border-border hover:bg-white/[0.02]">
                    <td className="max-w-64 truncate px-4 py-3"><button onClick={() => setOpen(d.domain)} className="font-medium hover:underline" title={d.domain}>{d.domain}</button></td>
                    <td className="max-w-48 truncate px-4 py-3 text-muted">{d.processes.map((p) => p.name).join(', ')}</td>
                    <td className="px-4 py-3 text-muted">{d.devices.length}</td>
                    <td className="max-w-32 truncate px-4 py-3 text-muted">{d.ports.join(', ')}</td>
                    <td className="px-4 py-3">{d.sightings}×</td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{timeAgo(d.last_seen)}</td>
                    <td className="px-4 py-3"><Flags row={d} /></td>
                  </tr>))}</tbody>
              </table></div>
              {rows.length > 12 && <button onClick={() => setAll(!all)} className="mt-3 text-sm text-violet hover:underline">{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
            </>
          )}
          <p className="mt-4 text-xs text-muted">
            {q.data.lookups_enabled ? 'Names come from reverse DNS and can differ from the website address (for example a CDN name).' : 'Domain lookup is turned off, so only IP addresses are shown.'} Flags come from fixed detection rules (plaintext or uncommon port). They are prompts to check, not proof of a threat.
          </p>
        </>
      )}
      <Overlay open={!!selected} onClose={close} title={selected?.domain ?? ''} side>{selected && <DomainDetail row={selected} />}</Overlay>
    </section>
  )
}
