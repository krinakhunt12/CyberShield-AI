/** Brand mark (same artwork as public/favicon.svg) with the wordmark. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-3">
      <img src="/favicon.svg" alt="" width={size} height={size} className="drop-shadow-[0_0_14px_rgba(139,92,246,0.55)]" />
      <span className="flex flex-col leading-none">
        <span className="font-bold tracking-tight" style={{ fontSize: size * 0.55 }}>
          Cyber<span className="bg-gradient-to-r from-violet to-pink bg-clip-text text-transparent">Shield</span>
          <span className="ml-1.5 rounded-md border border-violet/50 px-1 align-middle text-[0.5em] font-semibold text-violet">AI</span>
        </span>
        <span className="mt-1 uppercase tracking-[0.28em] text-muted" style={{ fontSize: Math.max(9, size * 0.22) }}>Endpoint watch</span>
      </span>
    </span>
  )
}
