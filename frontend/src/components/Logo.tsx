/** Brand mark (same artwork as public/favicon.svg) with the wordmark. */
export function Logo({ size = 40, compact = false }: { size?: number; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <img src="/favicon.svg" alt={compact ? 'CyberShield AI' : ''} width={size} height={size} className="drop-shadow-[0_0_12px_rgba(139,92,246,0.5)]" />
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-bold tracking-tight" style={{ fontSize: size * 0.4 }}>
            CYBERSHIELD <span className="bg-gradient-to-r from-violet to-pink bg-clip-text text-transparent">AI</span>
          </span>
          <span className="mt-1.5 uppercase tracking-[0.22em] text-faint" style={{ fontSize: Math.max(9, size * 0.2) }}>Endpoint Security</span>
        </span>
      )}
    </span>
  )
}
