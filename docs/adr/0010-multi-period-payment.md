# One payment can settle several periods

Collecting quarterly or yearly is normal, so a single payment may cover more than one Periode Iuran. The treasurer ticks the periods it covers; the system splits the amount into one settlement per period, each valued at that period's own rate (see ADR 0007).

The payment produces **one** Kuitansi for the total handed over, listing the periods it covers. If the amount handed over does not match the sum of the ticked periods, the input is rejected — there is no partial payment and no overpayment, because both would make arrears ambiguous.
