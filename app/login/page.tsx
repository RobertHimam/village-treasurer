import { redirect } from "next/navigation";
import { CheckCircle2, LockKeyhole, Wallet } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/server/env";
import { isDemoMode } from "@/lib/server/demo";
import { SetupNotice } from "@/components/setup-notice";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

const FEATURES = [
  "Hanya pengurus yang bisa masuk",
  "Data tetap di spreadsheet RT",
  "Laporan siap diunduh PDF",
];

export default function LoginPage() {
  if (isDemoMode()) redirect("/transaksi");

  return (
    <main className="grid min-h-dvh bg-background lg:grid-cols-[1.15fr_1fr]">
      <section className="flex flex-col justify-between gap-8 bg-navy px-6 py-7 text-white sm:px-10 lg:px-14 lg:py-12">
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
            <Wallet className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[15px] leading-tight font-bold">Kas RT 31</p>
            <p className="text-[11px] text-white/60">
              RW 06 · Perum Surya Residence
            </p>
          </div>
        </div>

        <div className="max-w-xl">
          <p className="hidden text-[11px] font-semibold tracking-[0.16em] text-blue-300 uppercase lg:block">
            Aplikasi kas internal RT
          </p>
          <h1 className="mt-2 text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem] lg:mt-3 lg:text-[2.5rem]">
            Catatan kas RT yang rapi, bisa dipercaya.
          </h1>
          <p className="mt-3 text-[13px] leading-relaxed text-white/70 sm:text-sm">
            Iuran warga, saldo tiap buku, tunggakan, dan laporan dalam satu
            tempat.
          </p>
          <ul className="mt-7 hidden space-y-3 lg:block">
            {FEATURES.map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2.5 text-[13px] text-white/85"
              >
                <CheckCircle2
                  className="size-4 shrink-0 text-emerald"
                  aria-hidden="true"
                />
                {feature}
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden text-[11px] text-white/50 lg:block">
          RT 31 · RW 06 · Perum Surya Residence
        </p>
      </section>

      <section className="flex flex-col items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md rounded-2xl border border-line/80 bg-card p-6 shadow-card sm:p-8">
          <div className="hidden size-11 items-center justify-center rounded-xl bg-blue-soft text-blue sm:flex">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-[1.375rem] leading-tight font-bold tracking-tight text-ink">
            Masuk
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">
            Gunakan akun yang diberikan pengurus RT. Tidak ada pendaftaran
            mandiri.
          </p>
          <div className="mt-5">
            {isSupabaseConfigured() ? (
              <LoginForm />
            ) : (
              <SetupNotice detail="Layanan masuk belum dikonfigurasi." />
            )}
          </div>
        </div>
        <div className="w-full max-w-md space-y-3 sm:hidden">
          <p className="text-center text-[11.5px] text-muted-foreground">
            Lupa kata sandi? Hubungi pengurus RT.
          </p>
          <p className="pt-8 text-center text-[11px] text-muted-foreground">
            Aplikasi pencatatan kas internal RT
          </p>
        </div>
      </section>
    </main>
  );
}
