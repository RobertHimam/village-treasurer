import { formatRupiah, isWholeRupiah, MAX_AMOUNT } from "./money";
import { formatDateID, isFutureDate, isValidISODate } from "./date";
import {
  isFuturePeriod,
  isPlausibleMonth,
  isPlausibleYear,
  monthKeyOf,
  periodCode,
  periodKey,
  periodShort,
  rateForPeriod,
  resolvePeriods,
  totalOf,
  type Rate,
} from "./dues";
import type {
  Book,
  DuesPaymentDraft,
  FieldErrors,
  Household,
  TransactionDraft,
  TransferDraft,
} from "./types";

export const DESCRIPTION_MAX = 200;
export const BOOK_NAME_MAX = 80;
export const BOOK_DESCRIPTION_MAX = 300;
export const HOUSE_NO_MAX = 30;
export const HEAD_NAME_MAX = 100;

export interface BookTabRules {
  /** Tabs already used by other books (uppercase). */
  existingTabs: readonly string[];
  /** Tabs that belong to the system or to a built-in ledger (uppercase). */
  reservedTabs: readonly string[];
  currentTab?: string;
}

function validateCommonTransaction(
  draft: Pick<TransactionDraft, "date" | "description" | "amount">,
  today: string,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!draft.date) {
    errors.date = "Tanggal wajib diisi.";
  } else if (!isValidISODate(draft.date)) {
    errors.date = "Format tanggal tidak valid.";
  } else if (isFutureDate(draft.date, today)) {
    errors.date = "Tanggal tidak boleh melebihi hari ini.";
  }

  const description = draft.description?.trim() ?? "";
  if (!description) {
    errors.description = "Keterangan wajib diisi.";
  } else if (description.length > DESCRIPTION_MAX) {
    errors.description = `Keterangan maksimal ${DESCRIPTION_MAX} karakter.`;
  }

  if (!isWholeRupiah(draft.amount)) {
    errors.amount = "Nominal harus bilangan bulat rupiah lebih dari 0.";
  }

  return errors;
}

export function validateTransactionDraft(
  draft: TransactionDraft,
  ctx: { today: string; book?: Book | null },
): FieldErrors {
  const errors = validateCommonTransaction(draft, ctx.today);

  if (!draft.bookId) {
    errors.bookId = "Buku kas wajib dipilih.";
  } else if (!ctx.book) {
    errors.bookId = "Buku kas tidak ditemukan.";
  } else if (!ctx.book.active) {
    errors.bookId = "Buku kas tidak aktif.";
  }

  // Never default an unknown type to "in": a typo would record the money in
  // the wrong direction.
  if (draft.type !== "in" && draft.type !== "out") {
    errors.type = "Jenis transaksi harus masuk atau keluar.";
  }

  return errors;
}

export interface TransferValidation {
  errors: FieldErrors;
  /** Set when the amount exceeds the source balance; a forced save is allowed. */
  warning?: string;
}

export function validateTransferDraft(
  draft: TransferDraft,
  ctx: {
    today: string;
    source?: Book | null;
    destination?: Book | null;
    sourceBalance: number;
  },
): TransferValidation {
  const errors = validateCommonTransaction(draft, ctx.today);

  if (!draft.sourceBookId) {
    errors.sourceBookId = "Buku sumber wajib dipilih.";
  } else if (!ctx.source) {
    errors.sourceBookId = "Buku sumber tidak ditemukan.";
  } else if (!ctx.source.active) {
    errors.sourceBookId = "Buku sumber tidak aktif.";
  }

  if (!draft.destinationBookId) {
    errors.destinationBookId = "Buku tujuan wajib dipilih.";
  } else if (!ctx.destination) {
    errors.destinationBookId = "Buku tujuan tidak ditemukan.";
  } else if (!ctx.destination.active) {
    errors.destinationBookId = "Buku tujuan tidak aktif.";
  }

  if (
    draft.sourceBookId &&
    draft.destinationBookId &&
    draft.sourceBookId === draft.destinationBookId
  ) {
    errors.destinationBookId = "Buku tujuan harus berbeda dari buku sumber.";
  }

  if (Object.keys(errors).length > 0) return { errors };

  if (draft.amount > ctx.sourceBalance) {
    return {
      errors,
      warning: `Nominal ${formatRupiah(draft.amount)} melebihi saldo sumber ${formatRupiah(
        ctx.sourceBalance,
      )}. Konfirmasi untuk tetap melanjutkan.`,
    };
  }

  return { errors };
}

export function validateBookInput(
  input: { name: string; tab: string; description: string },
  rules: BookTabRules,
): FieldErrors {
  const errors: FieldErrors = {};
  const name = input.name.trim();
  const tab = input.tab.trim().toUpperCase();
  const reserved = rules.reservedTabs.map((item) => item.toUpperCase());
  const existing = rules.existingTabs.map((item) => item.toUpperCase());

  if (!name) errors.name = "Nama buku wajib diisi.";
  else if (name.length > BOOK_NAME_MAX)
    errors.name = `Nama buku maksimal ${BOOK_NAME_MAX} karakter.`;

  if (!tab) errors.tab = "Nama tab wajib diisi.";
  else if (tab.length > 60) errors.tab = "Nama tab maksimal 60 karakter.";
  else if (/[\[\]:*?/\\]/.test(tab))
    errors.tab = "Nama tab tidak boleh mengandung [ ] : * ? / \\.";
  else if (/^[=+\-@]/.test(tab))
    errors.tab = "Nama tab tidak boleh diawali = + - atau @.";
  else if (tab !== rules.currentTab) {
    if (reserved.includes(tab))
      errors.tab = "Nama tab itu dipakai data sistem. Pilih nama lain.";
    else if (existing.includes(tab)) errors.tab = "Tab sudah dipakai buku lain.";
  }

  if (input.description.trim().length > BOOK_DESCRIPTION_MAX)
    errors.description = `Deskripsi maksimal ${BOOK_DESCRIPTION_MAX} karakter.`;

  return errors;
}

export function validateHouseholdInput(
  input: Omit<Household, "id">,
  existing: Household[],
  currentId?: string,
  today?: string,
): FieldErrors {
  const errors: FieldErrors = {};
  const houseNo = input.houseNo.trim();
  const headName = input.headName.trim();

  if (!houseNo) errors.houseNo = "Nomor rumah wajib diisi.";
  else if (houseNo.length > HOUSE_NO_MAX)
    errors.houseNo = `Nomor rumah maksimal ${HOUSE_NO_MAX} karakter.`;
  else {
    const clash = existing.some(
      (kk) =>
        kk.id !== currentId &&
        kk.houseNo.trim().toLowerCase() === houseNo.toLowerCase(),
    );
    if (clash) errors.houseNo = "Nomor rumah sudah terdaftar.";
  }

  if (!headName) errors.headName = "Nama kepala keluarga wajib diisi.";
  else if (headName.length > HEAD_NAME_MAX)
    errors.headName = `Nama kepala keluarga maksimal ${HEAD_NAME_MAX} karakter.`;

  if (input.joinedOn) {
    if (!isValidISODate(input.joinedOn))
      errors.joinedOn = "Format tanggal mulai tidak valid.";
    else if (today && isFutureDate(input.joinedOn, today))
      errors.joinedOn = "Tanggal mulai tidak boleh melebihi hari ini.";
  }

  return errors;
}

export interface RateRules {
  /** Rates already in the TARIF tab. */
  existing: readonly Rate[];
  /** Rate being edited — rates are append-only, so this stays undefined. */
  currentId?: string;
}

/**
 * A rate row: the three splits must add up to the total, and a new row may not
 * repeat an existing effective date (changing a rate means a new row — ADR
 * 0007 — never editing the old one).
 */
export function validateRateInput(
  input: {
    year: number;
    effectiveFrom: string;
    total: number;
    kasRt: number;
    dansos: number;
    seventeen: number;
  },
  rules: RateRules,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!isPlausibleYear(input.year)) {
    errors.year = "Tahun harus antara 2000 dan 2100.";
  }

  if (!input.effectiveFrom) {
    errors.effectiveFrom = "Tanggal berlaku wajib diisi.";
  } else if (!isValidISODate(input.effectiveFrom)) {
    errors.effectiveFrom = "Format tanggal tidak valid.";
  }

  const parts: Array<{ key: string; label: string; value: number }> = [
    { key: "kasRt", label: "Kas RT", value: input.kasRt },
    { key: "dansos", label: "DANSOS", value: input.dansos },
    { key: "seventeen", label: "17-an", value: input.seventeen },
  ];
  let splitOk = true;
  for (const part of parts) {
    if (
      !Number.isInteger(part.value) ||
      part.value <= 0 ||
      part.value > MAX_AMOUNT
    ) {
      splitOk = false;
      errors[part.key] = `Nominal ${part.label} harus bilangan bulat rupiah lebih dari 0.`;
    }
  }

  const sum = parts.reduce((total, part) => total + part.value, 0);
  if (!isWholeRupiah(input.total)) {
    errors.total = "Total harus bilangan bulat rupiah lebih dari 0.";
  } else if (splitOk && input.total !== sum) {
    errors.total = `Total harus sama dengan jumlah ketiga bagian, yaitu ${formatRupiah(sum)}.`;
  }

  if (!errors.effectiveFrom) {
    const clash = rules.existing.some(
      (rate) =>
        rate.id !== rules.currentId &&
        rate.effectiveFrom === input.effectiveFrom,
    );
    if (clash) {
      errors.effectiveFrom =
        "Sudah ada tarif yang berlaku sejak tanggal itu. Pakai tanggal lain agar tidak ada dua tarif berlaku bersamaan.";
    }
  }

  return errors;
}

export interface DuesDraftRules {
  /** Today (ISO), used for the payment date and the period cut-off. */
  today: string;
  household: Household | null;
  rates: readonly Rate[];
  /** Period codes already settled for this KK. */
  paidPeriods: ReadonlySet<string>;
  /**
   * First month with per-KK records (ISO, optional). A period before go-live
   * was only aggregated in the old sheet, so accepting it would bill the KK
   * twice (PRD §5.4).
   */
  recordingStartsOn?: string | null;
}

/**
 * One payment: a past-or-today date, one or more periods that are already due,
 * none already paid, every period covered by a rate, and an amount that equals
 * the sum of those rates exactly — no partial payment, no overpayment (ADR
 * 0010).
 */
export function validateDuesDraft(
  draft: DuesPaymentDraft,
  rules: DuesDraftRules,
): FieldErrors {
  const errors: FieldErrors = {};

  if (!draft.householdId) {
    errors.householdId = "Pilih KK yang membayar.";
  } else if (!rules.household) {
    errors.householdId = "KK tidak ditemukan.";
  } else if (!rules.household.active) {
    errors.householdId =
      "KK ini sudah nonaktif dan tidak bisa dicatat iurannya.";
  }

  if (!draft.date) {
    errors.date = "Tanggal diterima wajib diisi.";
  } else if (!isValidISODate(draft.date)) {
    errors.date = "Format tanggal tidak valid.";
  } else if (isFutureDate(draft.date, rules.today)) {
    errors.date = "Tanggal diterima tidak boleh melebihi hari ini.";
  }

  const periods = draft.periods ?? [];
  if (periods.length === 0) {
    errors.periods = "Pilih minimal satu periode yang dibayar.";
  } else {
    const seen = new Set<string>();
    for (const period of periods) {
      const label = periodShort(period.year, period.month);
      if (!isPlausibleYear(period.year) || !isPlausibleMonth(period.month)) {
        errors.periods = `Periode ${label} tidak valid.`;
        break;
      }
      const code = periodCode(period.year, period.month);
      if (seen.has(code)) {
        errors.periods = `Periode ${label} dipilih dua kali.`;
        break;
      }
      seen.add(code);
    }

    if (!errors.periods) {
      const joinedKey =
        rules.household?.joinedOn && isValidISODate(rules.household.joinedOn)
          ? periodKey(
              Number(rules.household.joinedOn.slice(0, 4)),
              Number(rules.household.joinedOn.slice(5, 7)),
            )
          : null;
      const recordingKey = monthKeyOf(rules.recordingStartsOn);
      for (const period of periods) {
        const label = periodShort(period.year, period.month);
        if (isFuturePeriod(period, rules.today)) {
          errors.periods = `Periode ${label} belum jatuh tempo dan belum boleh dibayar.`;
          break;
        }
        if (joinedKey !== null && periodKey(period.year, period.month) < joinedKey) {
          errors.periods = `Periode ${label} sebelum KK ini bergabung (${formatDateID(
            rules.household?.joinedOn ?? "",
          )}), jadi bukan tanggungannya.`;
          break;
        }
        if (
          recordingKey !== null &&
          periodKey(period.year, period.month) < recordingKey
        ) {
          errors.periods = `Periode ${label} ada sebelum pencatatan per KK dimulai, jadi sudah tercatat sebagai rekap lama. Pilih periode mulai ${periodShort(
            Number(rules.recordingStartsOn!.slice(0, 4)),
            Number(rules.recordingStartsOn!.slice(5, 7)),
          )}.`;
          break;
        }
        if (rules.paidPeriods.has(periodCode(period.year, period.month))) {
          errors.periods = `Periode ${label} sudah dibayar untuk KK ini.`;
          break;
        }
        if (!rateForPeriod(rules.rates, period.year, period.month)) {
          errors.periods = `Belum ada tarif untuk periode ${label}. Tambahkan tarif dulu di halaman Tarif.`;
          break;
        }
      }
    }
  }

  if (!isWholeRupiah(draft.amount)) {
    errors.amount =
      "Nominal harus bilangan bulat rupiah lebih dari 0.";
  } else if (!errors.periods && !errors.householdId && !errors.date) {
    const total = totalOf(resolvePeriods(rules.rates, draft.periods));
    if (draft.amount !== total) {
      errors.amount = `Nominal harus sama persis dengan total tagihan ${formatRupiah(total)}. Tidak ada pembayaran sebagian atau lebih.`;
    }
  }

  return errors;
}

export function firstError(errors: FieldErrors): string | null {
  const key = Object.keys(errors)[0];
  return key ? errors[key] : null;
}

export function describeTransaction(draft: TransactionDraft): string {
  const kind = draft.type === "in" ? "masuk" : "keluar";
  return `${kind} ${formatRupiah(draft.amount)} pada ${formatDateID(draft.date)}`;
}
