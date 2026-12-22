"use client";

/** Mobile year dropdown (GET form) for the public dues page. */
export function PublicYearSelect({
  years,
  year,
}: {
  years: number[];
  year: number;
}) {
  return (
    <form method="get" action="/iuran-warga" className="sm:hidden">
      <label htmlFor="public-year" className="sr-only">
        Pilih tahun
      </label>
      <select
        id="public-year"
        name="tahun"
        defaultValue={year}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="select-control h-11 rounded-lg border border-line bg-card px-3 text-[12px] font-semibold text-ink focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none"
      >
        {years.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="ml-1 h-11 rounded-lg border border-line px-3 text-xs">
          Pilih
        </button>
      </noscript>
    </form>
  );
}
