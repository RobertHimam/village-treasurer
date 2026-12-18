/**
 * Startup guard for the local demo. `LOCAL_DEMO=true` must fail loudly on a
 * production server, not only on the first page that happens to read it.
 */
export async function register() {
  if (
    process.env.NODE_ENV === "production" &&
    (process.env.LOCAL_DEMO ?? "").trim().toLowerCase() === "true"
  ) {
    throw new Error(
      "LOCAL_DEMO=true tidak diizinkan saat NODE_ENV=production. Hapus variabel itu dari environment sebelum menjalankan aplikasi produksi.",
    );
  }
}
