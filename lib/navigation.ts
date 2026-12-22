/**
 * Build a pathname + query string with one query flag removed and all other
 * parameters preserved (e.g. removing ?aksi=baru without dropping ?buku/?kk).
 */
export function hrefWithoutAksi(
  pathname: string,
  search: string | URLSearchParams,
): string {
  const params = new URLSearchParams(
    typeof search === "string" ? search : search.toString(),
  );
  params.delete("aksi");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
