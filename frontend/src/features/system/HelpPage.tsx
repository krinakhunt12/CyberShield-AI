import { Panel } from '@/components/ui/panel'
import { PageHeader } from '@/components/ui/states'

const TOPICS: [string, string[]][] = [
  ['Add a device', ['Open Devices, choose Add device and generate a token.', 'On the Windows computer, run the enroll command shown, then "main.py run".', 'Install the agent only where you are authorised to monitor, and tell the users.']],
  ['Investigate an alert', ['Open Security Alerts and choose Investigate.', 'Read the evidence and recommended steps.', 'Move it through Acknowledge, Start investigation, then Resolve or False positive. Add notes as you go.']],
  ['What the agent collects', ['CPU, memory, disk and network counters; process names and paths; connection addresses and ports.', 'USB storage events; hardware, OS, drives, network adapters, signed-in user names, security settings and installed programs.', 'Never: command lines, file contents, keystrokes, passwords, browser data or packet contents.']],
  ['Reading the risk score', ['It is the capped sum of open-alert weights: critical 40, high 25, medium 10, low 3.', 'It is a simple heuristic, not a probability. Zero alerts does not prove a computer is safe.']],
  ['Troubleshooting', ['Device shows Offline: check the agent is running and can reach the server ("main.py status").', 'No hardware details: restart the agent so it sends inventory (version 0.2.0 or newer).', '"Polling" in the header: the live connection is down; pages still refresh on a timer.']],
]

export function HelpPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Help & Documentation" subtitle="Everyday tasks. Full documents are in the project's documentation folder." />
      <div className="grid gap-4 lg:grid-cols-2">
        {TOPICS.map(([title, items]) => <Panel key={title} title={title}><ul className="list-disc space-y-2 pl-5 text-sm text-muted">{items.map((i) => <li key={i}>{i}</li>)}</ul></Panel>)}
      </div>
    </div>
  )
}
