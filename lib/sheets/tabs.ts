/**
 * Sheet layout constants — must match ADR 0015 exactly.
 * Tab names, column headers and data values stay in Indonesian because the
 * spreadsheet already uses them; only the app's UI copy is translated.
 */

export const LEDGER_TABS = ["KAS RT", "KAS DANSOS", "KAS 17 AGUSTUS"] as const;
export type LedgerTab = (typeof LEDGER_TABS)[number];

/** Ledger columns: A..F. Existing rows keep A..E untouched; F is the new ID. */
export const LEDGER_HEADERS = [
  "Tanggal",
  "Nama Kegiatan",
  "Pemasukan",
  "Pengeluaran",
  "Saldo",
  "ID",
] as const;

export const SUPPORTING_TABS = {
  BUKU: ["ID", "Nama", "Tab", "Deskripsi", "Aktif"],
  KK: ["ID", "Nomor Rumah", "Nama Kepala Keluarga", "Aktif", "Tanggal Mulai"],
  TARIF: ["ID", "Tahun", "Berlaku Dari", "Total", "Kas RT", "DANSOS", "17-an"],
  IURAN: [
    "ID",
    "No Kuitansi",
    "KK ID",
    "Tanggal Bayar",
    "Periode Tahun",
    "Periode Bulan",
    "Nominal",
    "Tarif ID",
    "Dicatat Oleh",
  ],
  BEBAN: ["ID", "Nama", "Buku ID", "Tipe", "Nominal", "Aktif"],
  BEBAN_BULAN: [
    "ID",
    "Beban ID",
    "Tahun",
    "Bulan",
    "Nominal",
    "Status",
    "Transaksi ID",
  ],
  PENGATURAN: ["Kunci", "Nilai"],
  AUDIT: [
    "Waktu",
    "Pengguna",
    "Entitas",
    "Entitas ID",
    "Aksi",
    "Field",
    "Nilai Lama",
    "Nilai Baru",
  ],
  REKAP_LEGACY: [
    "Tahun",
    "Bulan",
    "Jumlah KK Bayar",
    "Total",
    "Kas RT",
    "DANSOS",
    "17-an",
  ],
} as const satisfies Record<string, readonly string[]>;

export type SupportingTab = keyof typeof SUPPORTING_TABS;

export const SUPPORTING_TAB_NAMES = Object.keys(
  SUPPORTING_TABS,
) as SupportingTab[];

/** Default books seeded once into an empty BUKU tab. */
export const DEFAULT_BOOKS = [
  { name: "Kas RT", tab: "KAS RT", description: "Kas operasional RT" },
  {
    name: "Kas DANSOS",
    tab: "KAS DANSOS",
    description: "Dana sosial warga",
  },
  {
    name: "Kas 17-an",
    tab: "KAS 17 AGUSTUS",
    description: "Kas kegiatan 17 Agustus",
  },
] as const;

/**
 * Rate seeded once into an empty TARIF tab: the 2026 scheme,
 * 65.000 = 57.000 (Kas RT) + 5.000 (DANSOS) + 3.000 (17-an).
 */
export const DEFAULT_RATES = [
  {
    year: 2026,
    effectiveFrom: "2026-01-01",
    total: 65000,
    kasRt: 57000,
    dansos: 5000,
    seventeen: 3000,
  },
] as const;

export const AUDIT_HEADER = SUPPORTING_TABS.AUDIT;

/**
 * Turn a book name into a valid sheet title: uppercase, no characters Google
 * Sheets forbids in tab names, max 60 characters.
 */
export function toTabName(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\[\]:*?/\\]/g, "-")
    .replace(/\s+/g, " ")
    .slice(0, 60);
}

/**
 * Tab names a cash book may not use: every system tab and every ledger tab.
 * A book named "AUDIT" or "KK" would point the app at another tab's data (S1).
 */
export const RESERVED_TABS: readonly string[] = [
  ...LEDGER_TABS,
  ...SUPPORTING_TAB_NAMES,
];

export function isReservedTab(tab: string): boolean {
  const normalized = tab.trim().toUpperCase();
  return RESERVED_TABS.some((reserved) => reserved.toUpperCase() === normalized);
}
