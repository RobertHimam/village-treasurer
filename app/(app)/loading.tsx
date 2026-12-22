export default function AppLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Memuat data…</span>
      {/* Header: title + action button */}
      <div className="flex flex-wrap items-start justify-between gap-3 ">
        <div className="space-y-2">
          <div className="h-7 w-40 animate-pulse rounded bg-muted" />
          <div className="h-4 w-64 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-11 w-32 animate-pulse rounded-xl bg-muted" />
      </div>
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-[4.5rem] animate-pulse rounded-xl border border-line/80 bg-muted/60"
          />
        ))}
      </div>
      {/* Toolbar + list */}
      <div className="space-y-3 rounded-xl border border-line/80 bg-card p-4">
        <div className="h-11 w-full animate-pulse rounded-xl bg-muted sm:w-72" />
        <div className="h-64 w-full animate-pulse rounded-xl bg-muted/60" />
      </div>
    </div>
  );
}
