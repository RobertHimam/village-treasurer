/**
 * Monthly dues recap for the Iuran page: target vs collected for the current
 * WIB month. Pure helper so the numbers can be unit tested.
 */
import type { Rate, Receipt } from "./dues";
import { formatPercentID } from "./money";

export interface MonthlyRecapInput {
  /** Every receipt, newest first; filtered here by `monthKey` on the date. */
  receipts: readonly Receipt[];
  /**
   * IDs of active households (M). `paidHouseholdCount` only counts receipts
   * belonging to these households, so N can never exceed M after a household
   * is deactivated.
   */
  activeHouseholdIds: readonly string[];
  /** Rate that values the current month, or null when none exists. */
  rate: Rate | null;
  /** "YYYY-MM" of the running WIB month. */
  monthKey: string;
}

export interface MonthlyRecap {
  rateAvailable: boolean;
  receiptCount: number;
  activeHouseholdCount: number;
  /** Unique households that paid at least once this month. */
  paidHouseholdCount: number;
  target: number;
  collected: number;
  /** collected - target (can be negative). */
  variance: number;
  /** Raw ratio; 0 when target is 0. */
  percent: number;
  /** Clamped 0..100 for the progress bar. */
  barPercent: number;
  percentLabel: string;
  split: { kasRt: number; dansos: number; seventeen: number };
}

export function buildMonthlyRecap({
  receipts,
  activeHouseholdIds,
  rate,
  monthKey,
}: MonthlyRecapInput): MonthlyRecap {
  const activeIds = new Set(activeHouseholdIds);
  const activeHouseholdCount = activeIds.size;
  const thisMonth = receipts.filter((receipt) =>
    receipt.date.startsWith(monthKey),
  );
  const collected = thisMonth.reduce((sum, receipt) => sum + receipt.total, 0);
  const split = thisMonth.reduce(
    (sum, receipt) => ({
      kasRt: sum.kasRt + receipt.split.kasRt,
      dansos: sum.dansos + receipt.split.dansos,
      seventeen: sum.seventeen + receipt.split.seventeen,
    }),
    { kasRt: 0, dansos: 0, seventeen: 0 },
  );
  const uniqueHouseholds = new Set(
    thisMonth
      .filter((receipt) => activeIds.has(receipt.household.id))
      .map((receipt) => receipt.household.id),
  );
  const target = rate ? rate.total * activeHouseholdCount : 0;
  const percent = target > 0 ? (collected / target) * 100 : 0;
  const barPercent = Math.min(100, Math.max(0, percent));

  return {
    rateAvailable: rate !== null,
    receiptCount: thisMonth.length,
    activeHouseholdCount,
    paidHouseholdCount: uniqueHouseholds.size,
    target,
    collected,
    variance: collected - target,
    percent,
    barPercent,
    percentLabel: formatPercentID(percent),
    split,
  };
}
