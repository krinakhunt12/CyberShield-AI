import type { ReactNode } from 'react'

export function Table({ cols, min = 640, children }: { cols: string[]; min?: number; children: ReactNode }) {
  return (
    <div className="max-h-[480px] overflow-auto">
      <table className="w-full text-left text-sm" style={{ minWidth: min }}>
        <thead className="sticky top-0 bg-card"><tr>{cols.map((c) => <th key={c} className="eyebrow px-4 py-2.5">{c}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
export const Row = ({ children }: { children: ReactNode }) => <tr className="border-t border-border hover:bg-violet/5">{children}</tr>
