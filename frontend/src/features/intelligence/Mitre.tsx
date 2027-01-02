import { Panel } from '@/components/ui/panel'
import type { Alert } from '@/types/api'

// Mirrors backend/app/detection/rules.py (documented in documentation/DETECTION_RULES.md).
const MONITORED: [string, string, string, string][] = [
  ['T1091', 'Replication via removable media', 'USB-001', 'Initial access'],
  ['T1052.001', 'Exfiltration over USB', 'USB-001', 'Exfiltration'],
  ['T1204.002', 'User execution: malicious file', 'PROC-001', 'Execution'],
  ['T1036', 'Masquerading', 'PROC-001', 'Defense evasion'],
  ['T1003', 'OS credential dumping', 'PROC-002', 'Credential access'],
  ['T1046', 'Network service discovery', 'NET-001', 'Discovery'],
  ['T1496', 'Resource hijacking', 'RES-001', 'Impact'],
]
const url = (t: string) => `https://attack.mitre.org/techniques/${t.replace('.', '/')}/`

export function MitreCoverage({ alerts }: { alerts: Alert[] }) {
  const counts = new Map<string, number>()
  for (const a of alerts) for (const t of a.mitre) counts.set(t, (counts.get(t) ?? 0) + 1)
  const known = new Set(MONITORED.map(([t]) => t))
  const rows = [...MONITORED, ...[...counts.keys()].filter((t) => !known.has(t)).map((t): [string, string, string, string] => [t, 'Other technique', '—', 'Other'])]
  const observed = rows.filter(([t]) => counts.has(t)).length
  return (
    <Panel title="MITRE ATT&CK coverage" eyebrow={`${observed} of ${rows.length} rule-covered techniques observed`}>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map(([t, name, rule, tactic]) => {
          const n = counts.get(t)
          return (
            <li key={t}>
              <a href={url(t)} target="_blank" rel="noopener noreferrer" className={`lift block rounded-xl border p-3 ${n ? 'border-violet/60 bg-violet/10' : 'border-dashed border-border'}`}>
                <span className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-electric">{t}</span><span className="text-xs text-muted">{n ? `Observed ×${n}` : 'Not observed'}</span></span>
                <span className="mt-1 block text-sm">{name}</span>
                <span className="text-xs text-faint">{tactic} · {rule}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-xs text-faint">Counts use the latest 100 alerts. All other ATT&amp;CK techniques are <strong>not monitored</strong>. “Not observed” means no rule fired; it does not mean the technique is prevented.</p>
    </Panel>
  )
}
